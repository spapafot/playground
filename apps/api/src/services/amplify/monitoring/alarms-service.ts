import {
  DeleteAlarmsCommand,
  DescribeAlarmsCommand,
  paginateDescribeAlarms,
  PutMetricAlarmCommand,
  type MetricAlarm,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  GetTopicAttributesCommand,
  paginateListTopics,
  SubscribeCommand,
} from '@aws-sdk/client-sns';
import type { AmplifyContext } from '../amplify-context.js';
import { AmplifyRequestError, conflictError } from '../hosting/request-errors.js';

export const AMPLIFY_HOSTING_NAMESPACE = 'AWS/AmplifyHosting';
export const APP_DIMENSION = 'App';
const HTTP_NOT_FOUND = 404;
const EMAIL_PROTOCOL = 'email';
const TOPIC_UNSAFE_CHARACTERS = /[^A-Za-z0-9_-]/g;
// "amplify-<app id>-alarm-" takes at most 34 of an SNS topic name's 256 characters
const MAX_TOPIC_SUFFIX_LENGTH = 200;

/** The metrics of the Create alarm dialog: Requests ... Time to first byte (Latency). */
export const ALARM_METRICS = [
  'Requests',
  'BytesDownloaded',
  'BytesUploaded',
  '4xxErrors',
  '5xxErrors',
  'Latency',
] as const;

/** ">", ">=", "<" and the captured "=" (LessThanOrEqualToThreshold). */
export const ALARM_COMPARISON_OPERATORS = [
  'GreaterThanThreshold',
  'GreaterThanOrEqualToThreshold',
  'LessThanThreshold',
  'LessThanOrEqualToThreshold',
] as const;

/** "1 minute", "5 minutes" and "1 hour", in seconds. */
export const ALARM_PERIODS = [60, 300, 3600] as const;

export type AlarmMetricName = (typeof ALARM_METRICS)[number];

/** One row of the Alarms table. */
export interface AmplifyAlarmDto {
  alarmName: string;
  alarmArn: string;
  /** OK, ALARM or INSUFFICIENT_DATA. */
  state: string;
  stateUpdatedTimestamp: string | null;
  metricName: string;
  /** "Sum", or "Average" for Latency. */
  statistic: string | null;
  comparisonOperator: string;
  threshold: number | null;
  evaluationPeriods: number;
  /** Seconds. */
  period: number | null;
  /** The SNS topics the alarm notifies. */
  alarmActions: string[];
}

export interface AlarmTopicDto {
  topicArn: string;
  name: string;
}

/** "New": a topic Playground creates with these emails. "Existing": a topic of the account. */
export type AlarmNotificationInput =
  { type: 'NEW'; emails: string[] } | { type: 'EXISTING'; topicArn: string };

export interface CreateAlarmInput {
  alarmName: string;
  metricName: AlarmMetricName;
  comparisonOperator: (typeof ALARM_COMPARISON_OPERATORS)[number];
  threshold: number;
  evaluationPeriods: number;
  period: (typeof ALARM_PERIODS)[number];
  notification: AlarmNotificationInput;
}

/** Latency (time to first byte) is averaged; the other metrics are counts and are summed. */
export function alarmStatisticFor(metricName: AlarmMetricName): 'Sum' | 'Average' {
  return metricName === 'Latency' ? 'Average' : 'Sum';
}

export function alarmTopicName(appId: string, alarmName: string): string {
  const suffix = alarmName.replace(TOPIC_UNSAFE_CHARACTERS, '-').slice(0, MAX_TOPIC_SUFFIX_LENGTH);
  return `amplify-${appId}-alarm-${suffix}`;
}

function isAppAlarm(alarm: MetricAlarm, appId: string): boolean {
  return (
    alarm.Namespace === AMPLIFY_HOSTING_NAMESPACE &&
    (alarm.Dimensions ?? []).some(
      (dimension) => dimension.Name === APP_DIMENSION && dimension.Value === appId,
    )
  );
}

export function toAmplifyAlarmDto(alarm: MetricAlarm): AmplifyAlarmDto {
  return {
    alarmName: alarm.AlarmName ?? '',
    alarmArn: alarm.AlarmArn ?? '',
    state: alarm.StateValue ?? 'INSUFFICIENT_DATA',
    stateUpdatedTimestamp: alarm.StateUpdatedTimestamp?.toISOString() ?? null,
    metricName: alarm.MetricName ?? '',
    statistic: alarm.Statistic ?? null,
    comparisonOperator: alarm.ComparisonOperator ?? '',
    threshold: alarm.Threshold ?? null,
    evaluationPeriods: alarm.EvaluationPeriods ?? 1,
    period: alarm.Period ?? null,
    alarmActions: alarm.AlarmActions ?? [],
  };
}

/** The CloudWatch alarms on the AWS/AmplifyHosting metrics of this app (dimension App). */
export async function listAlarms(
  context: AmplifyContext,
  appId: string,
): Promise<AmplifyAlarmDto[]> {
  const alarms: AmplifyAlarmDto[] = [];
  for await (const page of paginateDescribeAlarms(
    { client: context.cloudwatch() },
    { AlarmTypes: ['MetricAlarm'] },
  )) {
    for (const alarm of page.MetricAlarms ?? []) {
      if (isAppAlarm(alarm, appId)) alarms.push(toAmplifyAlarmDto(alarm));
    }
  }
  return alarms;
}

async function describeAlarmsNamed(context: AmplifyContext, alarmNames: string[]) {
  return context.cloudwatch().send(
    new DescribeAlarmsCommand({
      AlarmNames: alarmNames,
      AlarmTypes: ['MetricAlarm', 'CompositeAlarm'],
    }),
  );
}

async function createAlarmTopic(
  context: AmplifyContext,
  appId: string,
  input: CreateAlarmInput,
  emails: string[],
): Promise<string> {
  const client = context.sns();
  const { TopicArn: topicArn = '' } = await client.send(
    new CreateTopicCommand({ Name: alarmTopicName(appId, input.alarmName) }),
  );
  for (const email of emails) {
    await client.send(
      new SubscribeCommand({ TopicArn: topicArn, Protocol: EMAIL_PROTOCOL, Endpoint: email }),
    );
  }
  return topicArn;
}

async function deleteTopicAfterFailure(context: AmplifyContext, topicArn: string): Promise<void> {
  try {
    await context.sns().send(new DeleteTopicCommand({ TopicArn: topicArn }));
  } catch {
    // The caller rethrows the error that failed the alarm, which says more than this one
  }
}

/**
 * Create alarm. PutMetricAlarm overwrites an alarm of the same name, so a taken name is refused
 * first. "New" creates a topic with email subscriptions, deleted again if the alarm fails.
 */
export async function createAlarm(
  context: AmplifyContext,
  appId: string,
  input: CreateAlarmInput,
): Promise<AmplifyAlarmDto> {
  const existing = await describeAlarmsNamed(context, [input.alarmName]);
  if ((existing.MetricAlarms?.length ?? 0) + (existing.CompositeAlarms?.length ?? 0) > 0) {
    throw conflictError(`An alarm named ${input.alarmName} already exists.`);
  }
  const notification = input.notification;
  if (notification.type === 'EXISTING') {
    // Answers 404 for a topic that does not exist, which PutMetricAlarm would accept
    await context.sns().send(new GetTopicAttributesCommand({ TopicArn: notification.topicArn }));
  }
  const topicArn =
    notification.type === 'NEW'
      ? await createAlarmTopic(context, appId, input, notification.emails)
      : notification.topicArn;

  try {
    await context.cloudwatch().send(
      new PutMetricAlarmCommand({
        AlarmName: input.alarmName,
        Namespace: AMPLIFY_HOSTING_NAMESPACE,
        MetricName: input.metricName,
        Dimensions: [{ Name: APP_DIMENSION, Value: appId }],
        Statistic: alarmStatisticFor(input.metricName),
        Period: input.period,
        EvaluationPeriods: input.evaluationPeriods,
        Threshold: input.threshold,
        ComparisonOperator: input.comparisonOperator,
        AlarmActions: [topicArn],
      }),
    );
  } catch (error) {
    if (notification.type === 'NEW') await deleteTopicAfterFailure(context, topicArn);
    throw error;
  }
  const { MetricAlarms: created = [] } = await describeAlarmsNamed(context, [input.alarmName]);
  return toAmplifyAlarmDto(created[0] ?? { AlarmName: input.alarmName });
}

/** Deletes alarms of this app only; their SNS topics stay, as in CloudWatch. */
export async function deleteAlarms(
  context: AmplifyContext,
  appId: string,
  alarmNames: string[],
): Promise<void> {
  const { MetricAlarms: alarms = [] } = await describeAlarmsNamed(context, alarmNames);
  const appAlarmNames = new Set(
    alarms.filter((alarm) => isAppAlarm(alarm, appId)).map((alarm) => alarm.AlarmName),
  );
  const missing = alarmNames.find((name) => !appAlarmNames.has(name));
  if (missing !== undefined) {
    throw new AmplifyRequestError(
      'ResourceNotFoundException',
      `The app has no alarm named ${missing}.`,
      HTTP_NOT_FOUND,
    );
  }
  await context.cloudwatch().send(new DeleteAlarmsCommand({ AlarmNames: alarmNames }));
}

/** The SNS topics "Existing SNS topic" offers. */
export async function listAlarmTopics(context: AmplifyContext): Promise<AlarmTopicDto[]> {
  const topics: AlarmTopicDto[] = [];
  for await (const page of paginateListTopics({ client: context.sns() }, {})) {
    for (const topic of page.Topics ?? []) {
      const topicArn = topic.TopicArn ?? '';
      topics.push({ topicArn, name: topicArn.slice(topicArn.lastIndexOf(':') + 1) });
    }
  }
  return topics.sort((left, right) => left.name.localeCompare(right.name));
}
