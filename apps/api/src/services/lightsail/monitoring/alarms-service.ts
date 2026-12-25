import {
  type Alarm,
  type AlarmState,
  type ComparisonOperator,
  type ContactProtocol,
  DeleteAlarmCommand,
  GetAlarmsCommand,
  type MetricName,
  PutAlarmCommand,
  TestAlarmCommand,
  type TreatMissingData,
} from '@aws-sdk/client-lightsail';
import { toApiError } from '../../../emulator/errors.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { toIso } from '../lightsail-mappers.js';
import { collectPages } from '../lightsail-pages.js';

/**
 * A Lightsail alarm on a resource's metric. The emulator never evaluates alarms: they stay
 * INSUFFICIENT_DATA until TestAlarm sets a state, which then stays.
 */
export interface AlarmSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  metricName: string;
  monitoredResourceName: string | null;
  /** Instance, LoadBalancer or RelationalDatabase. */
  monitoredResourceType: string | null;
  comparisonOperator: string;
  threshold: number;
  evaluationPeriods: number;
  /** null means every evaluation period has to breach. */
  datapointsToAlarm: number | null;
  /** Seconds per evaluation period (the emulator uses 300). */
  period: number | null;
  statistic: string | null;
  unit: string | null;
  /** breaching, notBreaching, ignore, missing. */
  treatMissingData: string | null;
  /** OK, ALARM, INSUFFICIENT_DATA. */
  state: string;
  contactProtocols: string[];
  notificationTriggers: string[];
  notificationEnabled: boolean;
}

export interface PutAlarmInput {
  alarmName: string;
  metricName: MetricName;
  monitoredResourceName: string;
  comparisonOperator: ComparisonOperator;
  threshold: number;
  evaluationPeriods: number;
  datapointsToAlarm?: number;
  treatMissingData: TreatMissingData;
  contactProtocols: ContactProtocol[];
  notificationTriggers: AlarmState[];
  notificationEnabled: boolean;
}

export function toAlarmSummary(alarm: Alarm): AlarmSummary {
  return {
    name: alarm.name ?? '',
    arn: alarm.arn ?? null,
    createdAt: toIso(alarm.createdAt),
    metricName: alarm.metricName ?? '',
    monitoredResourceName: alarm.monitoredResourceInfo?.name ?? null,
    monitoredResourceType: alarm.monitoredResourceInfo?.resourceType ?? null,
    comparisonOperator: alarm.comparisonOperator ?? '',
    threshold: alarm.threshold ?? 0,
    evaluationPeriods: alarm.evaluationPeriods ?? 1,
    datapointsToAlarm: alarm.datapointsToAlarm ?? null,
    period: alarm.period ?? null,
    statistic: alarm.statistic ?? null,
    unit: alarm.unit ?? null,
    treatMissingData: alarm.treatMissingData ?? null,
    state: alarm.state ?? 'INSUFFICIENT_DATA',
    contactProtocols: alarm.contactProtocols ?? [],
    notificationTriggers: alarm.notificationTriggers ?? [],
    notificationEnabled: alarm.notificationEnabled ?? false,
  };
}

const HTTP_NOT_FOUND = 404;

/** Every alarm, or only those on one resource. */
export async function listAlarms(
  context: LightsailContext,
  monitoredResourceName?: string,
): Promise<AlarmSummary[]> {
  const alarms = await collectPages(async (pageToken) => {
    const output = await context
      .lightsail()
      .send(new GetAlarmsCommand({ monitoredResourceName, pageToken }));
    return { items: output.alarms, nextPageToken: output.nextPageToken };
  });
  return alarms.map(toAlarmSummary);
}

export async function getAlarm(
  context: LightsailContext,
  alarmName: string,
): Promise<AlarmSummary> {
  const output = await context.lightsail().send(new GetAlarmsCommand({ alarmName }));
  return toAlarmSummary(output.alarms?.[0] ?? { name: alarmName });
}

async function hasAlarm(context: LightsailContext, alarmName: string): Promise<boolean> {
  try {
    await getAlarm(context, alarmName);
    return true;
  } catch (error) {
    if (toApiError(error).status === HTTP_NOT_FOUND) return false;
    throw error;
  }
}

/**
 * Creates an alarm. PutAlarm replaces every setting of an alarm that has the name already, on
 * whatever resource, so a taken name is refused here. It answers only its operation, so the alarm
 * is read back.
 */
export async function createAlarm(
  context: LightsailContext,
  input: PutAlarmInput,
): Promise<AlarmSummary> {
  if (await hasAlarm(context, input.alarmName)) {
    throw new LightsailRequestError(
      'OperationFailureException',
      `There is already an alarm named ${input.alarmName}. Enter another name.`,
    );
  }
  await context.lightsail().send(new PutAlarmCommand(input));
  return getAlarm(context, input.alarmName);
}

export async function deleteAlarm(context: LightsailContext, alarmName: string): Promise<void> {
  await context.lightsail().send(new DeleteAlarmCommand({ alarmName }));
}

/** Sets the alarm's state (and sends its notifications) to try it out. */
export async function testAlarm(
  context: LightsailContext,
  alarmName: string,
  state: AlarmState,
): Promise<void> {
  await context.lightsail().send(new TestAlarmCommand({ alarmName, state }));
}
