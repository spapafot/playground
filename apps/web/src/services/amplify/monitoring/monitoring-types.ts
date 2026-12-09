/** The API's Monitoring DTOs (apps/api/src/services/amplify/monitoring). */

export const ALARM_METRICS = [
  'Requests',
  'BytesDownloaded',
  'BytesUploaded',
  '4xxErrors',
  '5xxErrors',
  'Latency',
] as const;

export type AlarmMetricName = (typeof ALARM_METRICS)[number];

export const ALARM_OPERATORS = [
  'GreaterThanThreshold',
  'GreaterThanOrEqualToThreshold',
  'LessThanThreshold',
  'LessThanOrEqualToThreshold',
] as const;

export type AlarmOperator = (typeof ALARM_OPERATORS)[number];

/** "1 minute", "5 minutes" and "1 hour", in seconds. */
export const ALARM_PERIODS = [60, 300, 3600] as const;

export type AlarmPeriod = (typeof ALARM_PERIODS)[number];

export interface AmplifyAlarm {
  alarmName: string;
  alarmArn: string;
  /** OK, ALARM or INSUFFICIENT_DATA. */
  state: string;
  stateUpdatedTimestamp: string | null;
  metricName: string;
  statistic: string | null;
  comparisonOperator: string;
  threshold: number | null;
  evaluationPeriods: number;
  period: number | null;
  alarmActions: string[];
}

export interface AlarmTopic {
  topicArn: string;
  name: string;
}

export type AlarmNotificationInput =
  { type: 'NEW'; emails: string[] } | { type: 'EXISTING'; topicArn: string };

export interface CreateAlarmInput {
  alarmName: string;
  metricName: AlarmMetricName;
  comparisonOperator: AlarmOperator;
  threshold: number;
  evaluationPeriods: number;
  period: AlarmPeriod;
  notification: AlarmNotificationInput;
}

export interface AccessLogEntry {
  date: string;
  time: string;
  hostHeader: string;
  status: string;
  userAgent: string;
}

export interface AccessLogs {
  entries: AccessLogEntry[];
  /** The CSV as generated, for "Download". */
  csv: string;
}

export interface AccessLogsInput {
  domainName: string;
  /** ISO 8601 with an offset. */
  startTime: string;
  endTime: string;
}
