import type { MetricDimension } from '../metrics/metrics-types';

export type AlarmState = 'OK' | 'ALARM' | 'INSUFFICIENT_DATA';

export type ComparisonOperator =
  | 'GreaterThanThreshold'
  | 'GreaterThanOrEqualToThreshold'
  | 'LessThanThreshold'
  | 'LessThanOrEqualToThreshold';

export type TreatMissingData = 'missing' | 'notBreaching' | 'breaching' | 'ignore';

export type AlarmType = 'MetricAlarm' | 'CompositeAlarm';

/**
 * A metric or a composite alarm. Composite alarms have null metric fields, metric alarms null
 * composite fields.
 */
export interface AlarmSummary {
  name: string;
  arn: string;
  type: AlarmType;
  description: string | null;
  /** OK | ALARM | INSUFFICIENT_DATA as the emulator returns it. */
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
  statistic: string | null;
  period: number | null;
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

/** Every setting of a metric alarm but its name and tags, as an edit sends them. */
export interface MetricAlarmSettings {
  description?: string;
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
  statistic: string;
  period: number;
  evaluationPeriods: number;
  datapointsToAlarm: number;
  threshold: number;
  comparisonOperator: ComparisonOperator;
  treatMissingData: TreatMissingData;
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
}

export interface CreateAlarmInput extends MetricAlarmSettings {
  name: string;
  tags?: Record<string, string>;
}

export interface CompositeAlarmSettings {
  description?: string;
  alarmRule: string;
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
  actionsSuppressor?: string;
  /** Seconds. */
  actionsSuppressorWaitPeriod?: number;
  /** Seconds. */
  actionsSuppressorExtensionPeriod?: number;
}

export interface CreateCompositeAlarmInput extends CompositeAlarmSettings {
  name: string;
  tags?: Record<string, string>;
}

export interface AlarmHistoryEntry {
  timestamp: string;
  /** ConfigurationUpdate, StateUpdate or Action. */
  type: string;
  summary: string;
  data: string | null;
}

export interface SnsTopicOption {
  name: string;
  arn: string;
}

/** An EC2 Auto Scaling policy an alarm can run. */
export interface ScalingPolicyOption {
  name: string;
  arn: string;
  autoScalingGroupName: string;
  policyType: string | null;
}

export type MuteRuleStatus = 'SCHEDULED' | 'ACTIVE' | 'EXPIRED';

export interface MuteRuleSummary {
  name: string;
  arn: string;
  status: string | null;
  /** recurring or one-time. */
  muteType: string | null;
  expireDate: string | null;
  lastUpdatedTimestamp: string | null;
}

export interface MuteRuleDetail extends MuteRuleSummary {
  description: string | null;
  expression: string;
  /** ISO 8601 duration such as PT4H. */
  duration: string;
  timezone: string;
  alarmNames: string[];
  startDate: string | null;
}

/** Every setting of a mute rule but its name; an edit sends them all. */
export interface MuteRuleSettings {
  description?: string;
  expression: string;
  duration: string;
  timezone?: string;
  alarmNames: string[];
  startDate?: string;
  expireDate?: string;
}

export interface CreateMuteRuleInput extends MuteRuleSettings {
  name: string;
}

export interface MutedAlarm {
  alarmName: string;
  muteRuleNames: string[];
}
