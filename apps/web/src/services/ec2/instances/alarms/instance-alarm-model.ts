import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../../config';
import {
  actionKindOf,
  MAX_ACTIONS_PER_STATE,
  toActionArn,
  toActionDraft,
  createActionDraft,
  type Ec2ActionType,
} from '../../../cloudwatch/alarms/actions/alarm-actions-model';
import { COMPARISON_OPERATORS } from '../../../cloudwatch/alarms/alarm-format';
import type {
  AlarmSummary,
  ComparisonOperator,
  MetricAlarmSettings,
} from '../../../cloudwatch/alarms/alarms-types';
import {
  parseThreshold,
  toAlarmSettings,
  valuesFromAlarm,
} from '../../../cloudwatch/alarms/create-alarm/create-alarm-model';
import { DEFAULT_PERIOD_SECONDS } from '../../../cloudwatch/metrics/metrics-format';
import type { GraphedMetric } from '../../../cloudwatch/metrics/metrics-types';
import { wholeNumberError } from '../../shared/whole-number';

export const EC2_NAMESPACE = 'AWS/EC2';
export const INSTANCE_ID_DIMENSION = 'InstanceId';
export const STATUS_CHECK_METRIC = 'StatusCheckFailed';
/** The value of the topic list's "Create a new topic". */
export const NEW_TOPIC = 'new';

const SECONDS_PER_DAY = 86_400;
const SECONDS_PER_HOUR = 3600;
const DAYS_PER_WEEK = 7;
const MAX_ALARM_NAME_LENGTH = 255;
const MAX_TOPIC_NAME_LENGTH = 256;
const ASCII_PATTERN = /^[\x20-\x7e]+$/;
const TOPIC_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const DEFAULT_CPU_THRESHOLD = '80';
// A failed check counts 1, so an average just below 1 means that every check failed
const DEFAULT_STATUS_CHECK_THRESHOLD = '0.99';

export interface InstanceMetricOption {
  value: string;
  label: string;
  unit: 'Percent' | 'Bytes' | 'Count';
}

/** "Type of data to sample": the AWS/EC2 metrics of one instance. */
export const INSTANCE_METRIC_OPTIONS: readonly InstanceMetricOption[] = [
  { value: 'CPUUtilization', label: 'CPU utilization', unit: 'Percent' },
  { value: 'DiskReadBytes', label: 'Disk reads', unit: 'Bytes' },
  { value: 'DiskReadOps', label: 'Disk read operations', unit: 'Count' },
  { value: 'DiskWriteBytes', label: 'Disk writes', unit: 'Bytes' },
  { value: 'DiskWriteOps', label: 'Disk write operations', unit: 'Count' },
  { value: 'NetworkIn', label: 'Network in', unit: 'Bytes' },
  { value: 'NetworkOut', label: 'Network out', unit: 'Bytes' },
  { value: 'NetworkPacketsIn', label: 'Network packets in', unit: 'Count' },
  { value: 'NetworkPacketsOut', label: 'Network packets out', unit: 'Count' },
  { value: 'MetadataNoToken', label: 'Metadata no token', unit: 'Count' },
  { value: STATUS_CHECK_METRIC, label: 'Status check failed: either', unit: 'Count' },
  { value: 'StatusCheckFailed_Instance', label: 'Status check failed: instance', unit: 'Count' },
  { value: 'StatusCheckFailed_System', label: 'Status check failed: system', unit: 'Count' },
];

/** "Group samples by". */
export const SAMPLE_STATISTICS = [
  { value: 'Average', label: 'Average' },
  { value: 'Minimum', label: 'Minimum' },
  { value: 'Maximum', label: 'Maximum' },
  { value: 'Sum', label: 'Sum' },
  { value: 'SampleCount', label: 'Sample count' },
] as const;

export interface InstanceAlarmValues {
  notifies: boolean;
  /** A topic ARN, NEW_TOPIC or empty. */
  topicArn: string;
  newTopicName: string;
  runsAction: boolean;
  action: Ec2ActionType;
  statistic: string;
  metricName: string;
  comparisonOperator: ComparisonOperator;
  thresholdText: string;
  periodsText: string;
  period: number;
  /** Null while the name follows the metric and the condition. */
  name: string | null;
}

export interface InstanceAlarmErrors {
  topic?: string;
  newTopicName?: string;
  action?: string;
  threshold?: string;
  periods?: string;
  name?: string;
}

/** The threshold a metric starts with; empty when no value makes sense for every instance. */
export function defaultThreshold(metricName: string): string {
  if (metricName === 'CPUUtilization') return DEFAULT_CPU_THRESHOLD;
  return metricName.startsWith(STATUS_CHECK_METRIC) ? DEFAULT_STATUS_CHECK_THRESHOLD : '';
}

export function metricUnit(metricName: string): string {
  return INSTANCE_METRIC_OPTIONS.find((option) => option.value === metricName)?.unit ?? 'Value';
}

function isInstanceMetric(metricName: string | null): metricName is string {
  return INSTANCE_METRIC_OPTIONS.some((option) => option.value === metricName);
}

export function newInstanceAlarm(metricName: string | null): InstanceAlarmValues {
  const metric = isInstanceMetric(metricName) ? metricName : 'CPUUtilization';
  return {
    notifies: false,
    topicArn: '',
    newTopicName: '',
    runsAction: false,
    action: 'recover',
    statistic: 'Average',
    metricName: metric,
    comparisonOperator: 'GreaterThanOrEqualToThreshold',
    thresholdText: defaultThreshold(metric),
    periodsText: '1',
    period: DEFAULT_PERIOD_SECONDS,
    name: null,
  };
}

/** CloudWatch alarms on a metric of this instance, whether graphed alone or in metric math. */
export function isInstanceAlarm(alarm: AlarmSummary, instanceId: string): boolean {
  const dimensions = [
    ...alarm.dimensions,
    ...(alarm.math?.metrics ?? []).flatMap((metric) => metric.dimensions),
  ];
  return dimensions.some(
    (dimension) => dimension.name === INSTANCE_ID_DIMENSION && dimension.value === instanceId,
  );
}

/** The instances an alarm watches; an alarm on an Auto Scaling group or an AMI has none. */
export function watchedInstanceIds(alarm: AlarmSummary): string[] {
  const dimensions = [
    ...alarm.dimensions,
    ...(alarm.math?.metrics ?? []).flatMap((metric) => metric.dimensions),
  ];
  const ids = dimensions
    .filter((dimension) => dimension.name === INSTANCE_ID_DIMENSION)
    .map((dimension) => dimension.value);
  return [...new Set(ids)];
}

/**
 * True when this page shows every condition of the alarm. Metric math, anomaly detection, other
 * metrics, percentiles and "M out of N" datapoints are edited in CloudWatch.
 */
export function canEditHere(alarm: AlarmSummary): boolean {
  const datapoints = alarm.datapointsToAlarm ?? alarm.evaluationPeriods;
  return (
    alarm.type === 'MetricAlarm' &&
    !alarm.math &&
    !alarm.insightsQuery &&
    alarm.namespace === EC2_NAMESPACE &&
    isInstanceMetric(alarm.metricName) &&
    alarm.dimensions.length === 1 &&
    alarm.threshold !== null &&
    alarm.period !== null &&
    COMPARISON_OPERATORS.some((operator) => operator.value === alarm.comparisonOperator) &&
    SAMPLE_STATISTICS.some((statistic) => statistic.value === alarm.statistic) &&
    datapoints === alarm.evaluationPeriods
  );
}

function firstActionOf(alarm: AlarmSummary, kind: 'notification' | 'ec2'): string | undefined {
  return alarm.alarmActions.find((arn) => actionKindOf(arn) === kind);
}

/** The form's values for an existing alarm that canEditHere accepts. */
export function valuesOfAlarm(alarm: AlarmSummary): InstanceAlarmValues {
  const base = newInstanceAlarm(alarm.metricName);
  const topicArn = firstActionOf(alarm, 'notification');
  const actionArn = firstActionOf(alarm, 'ec2');
  return {
    ...base,
    notifies: topicArn !== undefined,
    topicArn: topicArn ?? '',
    runsAction: actionArn !== undefined,
    action: (actionArn && toActionDraft('ALARM', actionArn)?.ec2Action) || base.action,
    statistic: alarm.statistic ?? base.statistic,
    comparisonOperator: alarm.comparisonOperator as ComparisonOperator,
    thresholdText: String(alarm.threshold ?? ''),
    periodsText: String(alarm.evaluationPeriods),
    period: alarm.period ?? base.period,
    name: alarm.name,
  };
}

/** The name the console suggests for a new alarm. */
export function suggestedAlarmName(instanceId: string, values: InstanceAlarmValues): string {
  return `awsec2-${instanceId}-${values.comparisonOperator}-${values.metricName}`;
}

export function alarmNameOf(instanceId: string, values: InstanceAlarmValues): string {
  return (values.name ?? suggestedAlarmName(instanceId, values)).trim();
}

export function newTopicArn(topicName: string): string {
  return `arn:aws:sns:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:${topicName.trim()}`;
}

/** The alarm's actions with the topic and the instance action of the form; the others stay. */
export function toAlarmActions(values: InstanceAlarmValues, edited: AlarmSummary | null): string[] {
  const replaced = edited
    ? new Set([firstActionOf(edited, 'notification'), firstActionOf(edited, 'ec2')])
    : new Set<string | undefined>();
  const topicArn =
    values.topicArn === NEW_TOPIC ? newTopicArn(values.newTopicName) : values.topicArn;
  return [
    ...new Set([
      ...(edited?.alarmActions ?? []).filter((arn) => !replaced.has(arn)),
      ...(values.notifies ? [topicArn] : []),
      ...(values.runsAction
        ? [toActionArn({ ...createActionDraft('ec2'), ec2Action: values.action })]
        : []),
    ]),
  ];
}

/** CloudWatch looks back one day at most, or seven days with periods of an hour or more. */
function evaluationRangeError(periods: number, period: number): string | undefined {
  const maxDays = period >= SECONDS_PER_HOUR ? DAYS_PER_WEEK : 1;
  return periods * period > maxDays * SECONDS_PER_DAY
    ? `The periods can cover up to ${maxDays === 1 ? '1 day' : `${maxDays} days`} together.`
    : undefined;
}

function newTopicError(name: string, topicArns: readonly string[]): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a topic name.';
  if (trimmed.length > MAX_TOPIC_NAME_LENGTH) {
    return `A topic name can have up to ${MAX_TOPIC_NAME_LENGTH} characters.`;
  }
  if (!TOPIC_NAME_PATTERN.test(trimmed)) {
    return 'A topic name can include only letters, numbers, hyphens (-) and underscores (_).';
  }
  return topicArns.includes(newTopicArn(trimmed))
    ? `A topic named ${trimmed} already exists. Select it from the list.`
    : undefined;
}

function alarmNameError(name: string, takenNames: ReadonlySet<string>): string | undefined {
  if (!name) return 'Enter an alarm name.';
  if (name.length > MAX_ALARM_NAME_LENGTH) {
    return `An alarm name can have up to ${MAX_ALARM_NAME_LENGTH} characters.`;
  }
  if (!ASCII_PATTERN.test(name)) return 'An alarm name can include only ASCII characters.';
  return takenNames.has(name)
    ? `An alarm named ${name} already exists. Enter another name, or edit that alarm.`
    : undefined;
}

export interface InstanceAlarmContext {
  instanceId: string;
  /** The alarm being edited, or null for a new one. */
  edited: AlarmSummary | null;
  topicArns: readonly string[];
  takenNames: ReadonlySet<string>;
}

export function validateInstanceAlarm(
  values: InstanceAlarmValues,
  { instanceId, edited, topicArns, takenNames }: InstanceAlarmContext,
): InstanceAlarmErrors {
  const errors: InstanceAlarmErrors = {};
  if (values.notifies && !values.topicArn) errors.topic = 'Select an SNS topic.';
  if (values.notifies && values.topicArn === NEW_TOPIC) {
    errors.newTopicName = newTopicError(values.newTopicName, topicArns);
  }
  if (toAlarmActions(values, edited).length > MAX_ACTIONS_PER_STATE) {
    errors.action = `An alarm can have at most ${MAX_ACTIONS_PER_STATE} actions. Remove one in CloudWatch first.`;
  }
  if (parseThreshold(values.thresholdText) === null) errors.threshold = 'Enter a number.';
  const maxPeriods = (DAYS_PER_WEEK * SECONDS_PER_DAY) / Math.min(values.period, SECONDS_PER_HOUR);
  errors.periods =
    wholeNumberError(values.periodsText, 1, maxPeriods) ??
    evaluationRangeError(Number(values.periodsText), values.period);
  if (!edited) errors.name = alarmNameError(alarmNameOf(instanceId, values), takenNames);
  return errors;
}

export function hasErrors(errors: InstanceAlarmErrors): boolean {
  return Object.values(errors).some(Boolean);
}

/** The metric the alarm watches, as the sample graph draws it. */
export function sampledMetric(instanceId: string, values: InstanceAlarmValues): GraphedMetric {
  return {
    namespace: EC2_NAMESPACE,
    metricName: values.metricName,
    dimensions: [{ name: INSTANCE_ID_DIMENSION, value: instanceId }],
    stat: values.statistic,
    period: values.period,
  };
}

/** Every setting of the alarm. An edited alarm keeps those the page does not show. */
export function toInstanceAlarmSettings(
  instanceId: string,
  values: InstanceAlarmValues,
  edited: AlarmSummary | null,
): MetricAlarmSettings {
  const { namespace, metricName, dimensions, stat, period } = sampledMetric(instanceId, values);
  const kept: Pick<
    MetricAlarmSettings,
    'treatMissingData' | 'okActions' | 'insufficientDataActions'
  > = edited
    ? toAlarmSettings(valuesFromAlarm(edited))
    : { treatMissingData: 'missing', okActions: [], insufficientDataActions: [] };
  const periods = Number(values.periodsText);
  return {
    ...kept,
    namespace,
    metricName,
    dimensions,
    statistic: stat,
    period,
    evaluationPeriods: periods,
    datapointsToAlarm: periods,
    comparisonOperator: values.comparisonOperator,
    threshold: parseThreshold(values.thresholdText) ?? 0,
    alarmActions: toAlarmActions(values, edited),
  };
}
