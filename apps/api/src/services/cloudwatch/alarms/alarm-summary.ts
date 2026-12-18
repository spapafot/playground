import type { AlarmHistoryItem, CompositeAlarm, MetricAlarm } from '@aws-sdk/client-cloudwatch';
import { type MetricDimension, toMetricDimension } from '../metrics/metrics-service.js';

const DEFAULT_TREAT_MISSING_DATA = 'missing';
/** Composite alarms have no evaluation periods; this keeps the field a number for old clients. */
const COMPOSITE_EVALUATION_PERIODS = 1;

export const ALARM_TYPES = ['MetricAlarm', 'CompositeAlarm'] as const;
export type AlarmType = (typeof ALARM_TYPES)[number];

/**
 * A metric or a composite alarm. The metric fields are null (and evaluationPeriods 1) for
 * composite alarms, the composite fields null for metric alarms, so metric alarm clients that
 * predate composite alarms read the same shape.
 */
export interface AlarmSummary {
  name: string;
  arn: string;
  type: AlarmType;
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
  /** The unit the alarm's metric is filtered by, kept when the alarm is edited. */
  unit: string | null;
  evaluationPeriods: number;
  /** Null means the same as evaluationPeriods. */
  datapointsToAlarm: number | null;
  threshold: number | null;
  comparisonOperator: string;
  treatMissingData: string;
  alarmRule: string | null;
  actionsSuppressor: string | null;
  /** Seconds. */
  actionsSuppressorWaitPeriod: number | null;
  /** Seconds. */
  actionsSuppressorExtensionPeriod: number | null;
  /** Alarm, WaitPeriod or ExtensionPeriod while the suppressor holds the actions back. */
  actionsSuppressedBy: string | null;
  actionsSuppressedReason: string | null;
}

export interface AlarmHistoryEntry {
  timestamp: string;
  /** ConfigurationUpdate, StateUpdate or Action. */
  type: string;
  summary: string;
  /** The raw HistoryData JSON. */
  data: string | null;
}

export function toIsoTime(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

const NO_COMPOSITE_FIELDS = {
  alarmRule: null,
  actionsSuppressor: null,
  actionsSuppressorWaitPeriod: null,
  actionsSuppressorExtensionPeriod: null,
  actionsSuppressedBy: null,
  actionsSuppressedReason: null,
} as const;

export function toAlarmSummary(alarm: MetricAlarm): AlarmSummary {
  return {
    name: alarm.AlarmName ?? '',
    arn: alarm.AlarmArn ?? '',
    type: 'MetricAlarm',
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
    unit: alarm.Unit ?? null,
    evaluationPeriods: alarm.EvaluationPeriods ?? 1,
    datapointsToAlarm: alarm.DatapointsToAlarm ?? null,
    threshold: alarm.Threshold ?? null,
    comparisonOperator: alarm.ComparisonOperator ?? '',
    treatMissingData: alarm.TreatMissingData ?? DEFAULT_TREAT_MISSING_DATA,
    ...NO_COMPOSITE_FIELDS,
  };
}

export function toCompositeAlarmSummary(alarm: CompositeAlarm): AlarmSummary {
  return {
    name: alarm.AlarmName ?? '',
    arn: alarm.AlarmArn ?? '',
    type: 'CompositeAlarm',
    description: alarm.AlarmDescription || null,
    state: alarm.StateValue ?? 'INSUFFICIENT_DATA',
    stateReason: alarm.StateReason ?? null,
    stateUpdatedTimestamp: toIsoTime(alarm.StateUpdatedTimestamp),
    configurationUpdatedTimestamp: toIsoTime(alarm.AlarmConfigurationUpdatedTimestamp),
    actionsEnabled: alarm.ActionsEnabled ?? true,
    alarmActions: alarm.AlarmActions ?? [],
    okActions: alarm.OKActions ?? [],
    insufficientDataActions: alarm.InsufficientDataActions ?? [],
    namespace: null,
    metricName: null,
    dimensions: [],
    statistic: null,
    period: null,
    unit: null,
    evaluationPeriods: COMPOSITE_EVALUATION_PERIODS,
    datapointsToAlarm: null,
    threshold: null,
    comparisonOperator: '',
    treatMissingData: DEFAULT_TREAT_MISSING_DATA,
    alarmRule: alarm.AlarmRule ?? null,
    actionsSuppressor: alarm.ActionsSuppressor || null,
    actionsSuppressorWaitPeriod: alarm.ActionsSuppressorWaitPeriod ?? null,
    actionsSuppressorExtensionPeriod: alarm.ActionsSuppressorExtensionPeriod ?? null,
    actionsSuppressedBy: alarm.ActionsSuppressedBy ?? null,
    actionsSuppressedReason: alarm.ActionsSuppressedReason ?? null,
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
