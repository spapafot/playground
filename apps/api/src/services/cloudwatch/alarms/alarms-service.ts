import {
  type AlarmHistoryItem,
  type CloudWatchClient,
  type ComparisonOperator,
  DeleteAlarmsCommand,
  DescribeAlarmsCommand,
  DisableAlarmActionsCommand,
  EnableAlarmActionsCommand,
  type MetricAlarm,
  PutMetricAlarmCommand,
  type StateValue,
  paginateDescribeAlarmHistory,
  paginateDescribeAlarms,
} from '@aws-sdk/client-cloudwatch';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import { isPercentile } from '../metrics/metric-statistics.js';
import {
  type MetricDimension,
  toMetricDimension,
  toSdkDimensions,
} from '../metrics/metrics-service.js';

/** Bounds the alarm list and the history of one alarm. */
export const MAX_LISTED_ALARMS = 10_000;
export const MAX_HISTORY_ITEMS = 1000;
const DEFAULT_TREAT_MISSING_DATA = 'missing';

export const ALARM_STATES = ['OK', 'ALARM', 'INSUFFICIENT_DATA'] as const;
export type AlarmState = (typeof ALARM_STATES)[number];

/** Static-threshold operators; the anomaly detection band operators are not offered. */
export const STATIC_COMPARISON_OPERATORS = [
  'GreaterThanThreshold',
  'GreaterThanOrEqualToThreshold',
  'LessThanThreshold',
  'LessThanOrEqualToThreshold',
] as const satisfies readonly ComparisonOperator[];

export const TREAT_MISSING_DATA_VALUES = [
  'missing',
  'notBreaching',
  'breaching',
  'ignore',
] as const;

export interface AlarmSummary {
  name: string;
  arn: string;
  description: string | null;
  state: string;
  stateReason: string | null;
  stateUpdatedTimestamp: string | null;
  configurationUpdatedTimestamp: string | null;
  actionsEnabled: boolean;
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
  /** Null for alarms on metric math, which Playground does not create. */
  namespace: string | null;
  metricName: string | null;
  dimensions: MetricDimension[];
  /** Statistic, or the extended statistic such as "p90". */
  statistic: string | null;
  period: number | null;
  evaluationPeriods: number;
  /** Null means the same as evaluationPeriods. */
  datapointsToAlarm: number | null;
  threshold: number | null;
  comparisonOperator: string;
  treatMissingData: string;
}

export interface CreateAlarmInput {
  name: string;
  description?: string;
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
  statistic: string;
  period: number;
  evaluationPeriods: number;
  datapointsToAlarm: number;
  threshold: number;
  comparisonOperator: (typeof STATIC_COMPARISON_OPERATORS)[number];
  treatMissingData: (typeof TREAT_MISSING_DATA_VALUES)[number];
  actionsEnabled?: boolean;
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
}

export interface AlarmHistoryEntry {
  timestamp: string;
  /** ConfigurationUpdate, StateUpdate or Action. */
  type: string;
  summary: string;
  /** The raw HistoryData JSON. */
  data: string | null;
}

function toIsoTime(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toAlarmSummary(alarm: MetricAlarm): AlarmSummary {
  return {
    name: alarm.AlarmName ?? '',
    arn: alarm.AlarmArn ?? '',
    description: alarm.AlarmDescription || null,
    state: alarm.StateValue ?? 'INSUFFICIENT_DATA',
    stateReason: alarm.StateReason ?? null,
    stateUpdatedTimestamp: toIsoTime(alarm.StateUpdatedTimestamp),
    configurationUpdatedTimestamp: toIsoTime(alarm.AlarmConfigurationUpdatedTimestamp),
    actionsEnabled: alarm.ActionsEnabled ?? true,
    alarmActions: alarm.AlarmActions ?? [],
    okActions: alarm.OKActions ?? [],
    insufficientDataActions: alarm.InsufficientDataActions ?? [],
    namespace: alarm.Namespace ?? null,
    metricName: alarm.MetricName ?? null,
    dimensions: (alarm.Dimensions ?? []).map(toMetricDimension),
    statistic: alarm.Statistic ?? alarm.ExtendedStatistic ?? null,
    period: alarm.Period ?? null,
    evaluationPeriods: alarm.EvaluationPeriods ?? 1,
    datapointsToAlarm: alarm.DatapointsToAlarm ?? null,
    threshold: alarm.Threshold ?? null,
    comparisonOperator: alarm.ComparisonOperator ?? '',
    treatMissingData: alarm.TreatMissingData ?? DEFAULT_TREAT_MISSING_DATA,
  };
}

export function toAlarmHistoryEntry(item: AlarmHistoryItem): AlarmHistoryEntry {
  return {
    timestamp: toIsoTime(item.Timestamp) ?? '',
    type: item.HistoryItemType ?? '',
    summary: item.HistorySummary ?? '',
    data: item.HistoryData ?? null,
  };
}

export function createAlarmsService(getClient: () => CloudWatchClient) {
  async function listAlarms(state?: AlarmState): Promise<AlarmSummary[]> {
    const alarms: AlarmSummary[] = [];
    const pages = paginateDescribeAlarms(
      { client: getClient(), stopOnSameToken: true },
      { AlarmTypes: ['MetricAlarm'], StateValue: state as StateValue | undefined },
    );
    for await (const page of pages) {
      alarms.push(...(page.MetricAlarms ?? []).map(toAlarmSummary));
      if (alarms.length >= MAX_LISTED_ALARMS) break;
    }
    return alarms.slice(0, MAX_LISTED_ALARMS);
  }

  /** DescribeAlarms answers an empty list for a missing name instead of an error. */
  async function findAlarm(name: string): Promise<AlarmSummary | null> {
    const response = await getClient().send(
      new DescribeAlarmsCommand({ AlarmNames: [name], AlarmTypes: ['MetricAlarm'] }),
    );
    const alarm = response.MetricAlarms?.[0];
    return alarm ? toAlarmSummary(alarm) : null;
  }

  async function getAlarm(name: string): Promise<AlarmSummary> {
    const alarm = await findAlarm(name);
    if (!alarm) throw notFoundError(`The alarm ${name} does not exist.`);
    return alarm;
  }

  /** PutMetricAlarm overwrites an alarm of the same name, so creating checks first. */
  async function createAlarm(input: CreateAlarmInput): Promise<AlarmSummary> {
    if (await findAlarm(input.name)) {
      throw alreadyExistsError(`An alarm named ${input.name} already exists.`);
    }
    const percentile = isPercentile(input.statistic);
    await getClient().send(
      new PutMetricAlarmCommand({
        AlarmName: input.name,
        AlarmDescription: input.description || undefined,
        Namespace: input.namespace,
        MetricName: input.metricName,
        Dimensions: toSdkDimensions(input.dimensions),
        Statistic: percentile ? undefined : (input.statistic as MetricAlarm['Statistic']),
        ExtendedStatistic: percentile ? input.statistic : undefined,
        Period: input.period,
        EvaluationPeriods: input.evaluationPeriods,
        DatapointsToAlarm: input.datapointsToAlarm,
        Threshold: input.threshold,
        ComparisonOperator: input.comparisonOperator,
        TreatMissingData: input.treatMissingData,
        ActionsEnabled: input.actionsEnabled ?? true,
        AlarmActions: input.alarmActions,
        OKActions: input.okActions,
        InsufficientDataActions: input.insufficientDataActions,
      }),
    );
    return getAlarm(input.name);
  }

  async function deleteAlarm(name: string): Promise<void> {
    await getAlarm(name);
    await getClient().send(new DeleteAlarmsCommand({ AlarmNames: [name] }));
  }

  /** Both operations succeed silently for a missing alarm, so its existence is checked first. */
  async function setActionsEnabled(name: string, enabled: boolean): Promise<void> {
    await getAlarm(name);
    const command = enabled
      ? new EnableAlarmActionsCommand({ AlarmNames: [name] })
      : new DisableAlarmActionsCommand({ AlarmNames: [name] });
    await getClient().send(command);
  }

  /** Newest first, as DescribeAlarmHistory returns it. */
  async function getAlarmHistory(name: string): Promise<AlarmHistoryEntry[]> {
    await getAlarm(name);
    const items: AlarmHistoryEntry[] = [];
    const pages = paginateDescribeAlarmHistory(
      { client: getClient(), stopOnSameToken: true },
      { AlarmName: name },
    );
    for await (const page of pages) {
      items.push(...(page.AlarmHistoryItems ?? []).map(toAlarmHistoryEntry));
      if (items.length >= MAX_HISTORY_ITEMS) break;
    }
    return items.slice(0, MAX_HISTORY_ITEMS);
  }

  return { listAlarms, getAlarm, createAlarm, deleteAlarm, setActionsEnabled, getAlarmHistory };
}

export type AlarmsService = ReturnType<typeof createAlarmsService>;
