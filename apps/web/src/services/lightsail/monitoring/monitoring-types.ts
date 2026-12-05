// DTOs of apps/api/src/services/lightsail/monitoring.
import type { MetricSeries } from '../../../components/MetricChart';

export type InstanceMetricName =
  | 'CPUUtilization'
  | 'NetworkIn'
  | 'NetworkOut'
  | 'StatusCheckFailed'
  | 'StatusCheckFailed_Instance'
  | 'StatusCheckFailed_System'
  | 'BurstCapacityTime'
  | 'BurstCapacityPercentage'
  | 'MetadataNoToken';

export type ComparisonOperator =
  | 'GreaterThanOrEqualToThreshold'
  | 'GreaterThanThreshold'
  | 'LessThanThreshold'
  | 'LessThanOrEqualToThreshold';
export type TreatMissingData = 'breaching' | 'notBreaching' | 'ignore' | 'missing';
export type AlarmState = 'OK' | 'ALARM' | 'INSUFFICIENT_DATA';
export type ContactProtocol = 'Email' | 'SMS';

export interface MetricsAnswer {
  metrics: MetricSeries[];
  startTime: string;
  endTime: string;
}

/** A Lightsail alarm. The emulator never evaluates it: the state changes only with a test. */
export interface AlarmSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  metricName: string;
  monitoredResourceName: string | null;
  monitoredResourceType: string | null;
  comparisonOperator: string;
  threshold: number;
  evaluationPeriods: number;
  datapointsToAlarm: number | null;
  period: number | null;
  statistic: string | null;
  unit: string | null;
  treatMissingData: string | null;
  state: string;
  contactProtocols: string[];
  notificationTriggers: string[];
  notificationEnabled: boolean;
}

export interface PutAlarmInput {
  alarmName: string;
  metricName: string;
  monitoredResourceName: string;
  comparisonOperator: ComparisonOperator;
  threshold: number;
  evaluationPeriods: number;
  datapointsToAlarm: number;
  treatMissingData: TreatMissingData;
  contactProtocols: ContactProtocol[];
  notificationTriggers: AlarmState[];
  notificationEnabled: boolean;
}

/** Where alarm notifications go; one email address and one mobile number at most. */
export interface ContactMethodSummary {
  name: string;
  arn: string | null;
  protocol: string;
  contactEndpoint: string;
  /** PendingVerification, Valid, Invalid. */
  status: string;
  createdAt: string | null;
}
