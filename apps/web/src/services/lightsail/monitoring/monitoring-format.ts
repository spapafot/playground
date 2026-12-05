import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type {
  AlarmState,
  AlarmSummary,
  ComparisonOperator,
  ContactProtocol,
  InstanceMetricName,
  TreatMissingData,
} from './monitoring-types';

const SECONDS_PER_MINUTE = 60;
const BYTES_PER_UNIT = 1024;
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
// Lightsail evaluates alarms every 5 minutes, over at most 24 hours
export const ALARM_PERIOD_MINUTES = 5;
export const MAX_EVALUATION_PERIODS = 288;

const valueFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** "0 B", "1.5 KB", "12 MB". */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unitIndex = 0;
  while (Math.abs(value) >= BYTES_PER_UNIT && unitIndex < BYTE_UNITS.length - 1) {
    value /= BYTES_PER_UNIT;
    unitIndex += 1;
  }
  return `${valueFormatter.format(value)} ${BYTE_UNITS[unitIndex]}`;
}

export interface InstanceMetricOption {
  metricName: InstanceMetricName;
  label: string;
  description: string;
  /** The graph's y axis title. */
  unit: string;
  /** How a threshold reads after its value: "percent", "bytes", "minutes". */
  thresholdUnit: string;
  /** Graph values per metric value: BurstCapacityTime is published in seconds, graphed in minutes. */
  graphScale: number;
  /** The emulator's alarms cannot watch MetadataNoToken, though it answers its data. */
  canAlarm: boolean;
  valueFormatter?: (value: number) => string;
}

/** The metric select of the instance Metrics tab (built without a capture), in console order. */
export const INSTANCE_METRIC_OPTIONS: readonly InstanceMetricOption[] = [
  {
    metricName: 'CPUUtilization',
    label: 'CPU utilization',
    description: 'The percentage of allocated compute units the instance uses.',
    unit: 'Percent',
    thresholdUnit: 'percent',
    graphScale: 1,
    canAlarm: true,
  },
  {
    metricName: 'NetworkIn',
    label: 'Network in',
    description: 'The bytes the instance received on all network interfaces.',
    unit: 'Bytes',
    thresholdUnit: 'bytes',
    graphScale: 1,
    canAlarm: true,
    valueFormatter: formatBytes,
  },
  {
    metricName: 'NetworkOut',
    label: 'Network out',
    description: 'The bytes the instance sent on all network interfaces.',
    unit: 'Bytes',
    thresholdUnit: 'bytes',
    graphScale: 1,
    canAlarm: true,
    valueFormatter: formatBytes,
  },
  {
    metricName: 'StatusCheckFailed',
    label: 'Status check failures (any)',
    description: 'Failures of the instance or the system status check.',
    unit: 'Count',
    thresholdUnit: 'failures',
    graphScale: 1,
    canAlarm: true,
  },
  {
    metricName: 'StatusCheckFailed_Instance',
    label: 'Status check failures (instance)',
    description: 'Failures of the instance status check.',
    unit: 'Count',
    thresholdUnit: 'failures',
    graphScale: 1,
    canAlarm: true,
  },
  {
    metricName: 'StatusCheckFailed_System',
    label: 'Status check failures (system)',
    description: 'Failures of the system status check.',
    unit: 'Count',
    thresholdUnit: 'failures',
    graphScale: 1,
    canAlarm: true,
  },
  {
    metricName: 'BurstCapacityTime',
    label: 'Burst capacity minutes',
    description: 'The time the instance can run at full CPU from its accrued burst capacity.',
    unit: 'Minutes',
    thresholdUnit: 'minutes',
    graphScale: 1 / SECONDS_PER_MINUTE,
    canAlarm: true,
  },
  {
    metricName: 'BurstCapacityPercentage',
    label: 'Burst capacity percentage',
    description: 'The percentage of burst capacity the instance has left.',
    unit: 'Percent',
    thresholdUnit: 'percent',
    graphScale: 1,
    canAlarm: true,
  },
  {
    metricName: 'MetadataNoToken',
    label: 'Instance metadata service no token',
    description: 'Calls to the instance metadata service without a token (IMDSv1).',
    unit: 'Count',
    thresholdUnit: 'calls',
    graphScale: 1,
    canAlarm: false,
  },
];

export function metricOption(metricName: string): InstanceMetricOption | undefined {
  return INSTANCE_METRIC_OPTIONS.find((option) => option.metricName === metricName);
}

/** A threshold as the graph shows it (BurstCapacityTime in minutes). */
export function toGraphValue(metricName: string, value: number): number {
  return value * (metricOption(metricName)?.graphScale ?? 1);
}

/** A threshold typed in graph units, as the alarm stores it. */
export function fromGraphValue(metricName: string, value: number): number {
  return value / (metricOption(metricName)?.graphScale ?? 1);
}

export const COMPARISON_OPERATORS: readonly {
  value: ComparisonOperator;
  label: string;
  symbol: string;
}[] = [
  { value: 'GreaterThanOrEqualToThreshold', label: 'Greater than or equal to', symbol: '>=' },
  { value: 'GreaterThanThreshold', label: 'Greater than', symbol: '>' },
  { value: 'LessThanThreshold', label: 'Less than', symbol: '<' },
  { value: 'LessThanOrEqualToThreshold', label: 'Less than or equal to', symbol: '<=' },
];

export const TREAT_MISSING_DATA_OPTIONS: readonly { value: TreatMissingData; label: string }[] = [
  { value: 'missing', label: 'Treat missing data as missing' },
  { value: 'breaching', label: 'Treat missing data as breaching the threshold' },
  { value: 'notBreaching', label: 'Treat missing data as within the threshold' },
  { value: 'ignore', label: 'Ignore missing data (keep the current state)' },
];

export const ALARM_STATE_LABELS: Record<AlarmState, string> = {
  ALARM: 'In alarm',
  OK: 'OK',
  INSUFFICIENT_DATA: 'Insufficient data',
};

export function formatAlarmState(state: string): string {
  return ALARM_STATE_LABELS[state as AlarmState] ?? state;
}

export function alarmStateType(state: string): StatusIndicatorProps.Type {
  if (state === 'ALARM') return 'error';
  if (state === 'OK') return 'success';
  return 'stopped';
}

/** "CPU utilization >= 80 percent for 1 out of 2 datapoints (5 minutes each)". */
export function formatAlarmCondition(alarm: AlarmSummary): string {
  const option = metricOption(alarm.metricName);
  const operator =
    COMPARISON_OPERATORS.find((candidate) => candidate.value === alarm.comparisonOperator)
      ?.symbol ?? alarm.comparisonOperator;
  const threshold = valueFormatter.format(toGraphValue(alarm.metricName, alarm.threshold));
  const unit = option ? ` ${option.thresholdUnit}` : '';
  const datapoints = alarm.datapointsToAlarm ?? alarm.evaluationPeriods;
  const periodMinutes =
    (alarm.period ?? ALARM_PERIOD_MINUTES * SECONDS_PER_MINUTE) / SECONDS_PER_MINUTE;
  return `${option?.label ?? alarm.metricName} ${operator} ${threshold}${unit} for ${datapoints} out of ${alarm.evaluationPeriods} datapoints (${periodMinutes} minutes each)`;
}

/** "Email, SMS on In alarm, OK", "Off" or "-". */
export function formatAlarmNotifications(alarm: AlarmSummary): string {
  if (!alarm.notificationEnabled) return 'Off';
  if (alarm.contactProtocols.length === 0 || alarm.notificationTriggers.length === 0) {
    return EMPTY_VALUE;
  }
  const triggers = alarm.notificationTriggers.map(formatAlarmState).join(', ');
  return `${alarm.contactProtocols.join(', ')} on ${triggers}`;
}

/** "<instance>-<metric>-1", or the first number no alarm uses. */
export function defaultAlarmName(
  instanceName: string,
  metricName: string,
  existingNames: readonly string[],
): string {
  const taken = new Set(existingNames);
  let number = 1;
  while (taken.has(`${instanceName}-${metricName}-${number}`)) number += 1;
  return `${instanceName}-${metricName}-${number}`;
}

// E.164: a plus, the country code and at most 15 digits in all
const E164_PATTERN = /^\+[1-9]\d{1,14}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why a contact's address or number is not valid, or null. */
export function contactEndpointError(protocol: ContactProtocol, value: string): string | null {
  if (protocol === 'Email') {
    return EMAIL_PATTERN.test(value) ? null : 'Enter an email address such as name@example.com.';
  }
  return E164_PATTERN.test(value)
    ? null
    : 'Enter the number in E.164 format: a plus, the country code and the number.';
}
