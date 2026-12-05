import type { MetricDimension } from '../metrics/metrics-types';

export type AlarmState = 'OK' | 'ALARM' | 'INSUFFICIENT_DATA';

export type ComparisonOperator =
  | 'GreaterThanThreshold'
  | 'GreaterThanOrEqualToThreshold'
  | 'LessThanThreshold'
  | 'LessThanOrEqualToThreshold';

export type TreatMissingData = 'missing' | 'notBreaching' | 'breaching' | 'ignore';

export interface AlarmSummary {
  name: string;
  arn: string;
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
  comparisonOperator: ComparisonOperator;
  treatMissingData: TreatMissingData;
  alarmActions: string[];
  okActions: string[];
  insufficientDataActions: string[];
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
