import type { StatusLabelStatus } from '../ui';
import type { AlarmMetricName, AlarmOperator, AlarmPeriod, AmplifyAlarm } from './monitoring-types';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/** The metric choices of "Create alarm", as the console names them. */
export const ALARM_METRIC_LABELS: Readonly<Record<AlarmMetricName, string>> = {
  Requests: 'Requests',
  BytesDownloaded: 'Bytes downloaded',
  BytesUploaded: 'Bytes uploaded',
  '4xxErrors': '4xx errors',
  '5xxErrors': '5xx errors',
  Latency: 'Time to first byte',
};

/** The operator select of "Create alarm". The captured label of "<=" is "=" (sic). */
export const ALARM_OPERATOR_OPTIONS: Readonly<Record<AlarmOperator, string>> = {
  GreaterThanThreshold: '>',
  GreaterThanOrEqualToThreshold: '>=',
  LessThanThreshold: '<',
  LessThanOrEqualToThreshold: '=',
};

const OPERATOR_SYMBOLS: Readonly<Record<string, string>> = {
  GreaterThanThreshold: '>',
  GreaterThanOrEqualToThreshold: '>=',
  LessThanThreshold: '<',
  LessThanOrEqualToThreshold: '<=',
};

export const ALARM_PERIOD_LABELS: Readonly<Record<AlarmPeriod, string>> = {
  60: '1 minute',
  300: '5 minutes',
  3600: '1 hour',
};

export function alarmStatistic(metricName: AlarmMetricName): 'Sum' | 'Average' {
  return metricName === 'Latency' ? 'Average' : 'Sum';
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

export function durationLabel(seconds: number): string {
  if (seconds % SECONDS_PER_HOUR === 0) {
    return plural(seconds / SECONDS_PER_HOUR, 'hour');
  }
  if (seconds % SECONDS_PER_MINUTE === 0) {
    return plural(seconds / SECONDS_PER_MINUTE, 'minute');
  }
  return plural(seconds, 'second');
}

function metricLabel(metricName: string): string {
  return ALARM_METRIC_LABELS[metricName as AlarmMetricName] ?? metricName;
}

/** "Requests >= 1 for 1 datapoints within 1 minute". */
export function alarmCondition(alarm: AmplifyAlarm): string {
  const operator = OPERATOR_SYMBOLS[alarm.comparisonOperator] ?? alarm.comparisonOperator;
  const within =
    alarm.period === null ? '' : ` within ${durationLabel(alarm.period * alarm.evaluationPeriods)}`;
  return (
    `${metricLabel(alarm.metricName)} ${operator} ${alarm.threshold ?? '-'} ` +
    `for ${alarm.evaluationPeriods} datapoints${within}`
  );
}

const ALARM_STATES: Readonly<Record<string, { status: StatusLabelStatus; label: string }>> = {
  OK: { status: 'success', label: 'OK' },
  ALARM: { status: 'error', label: 'In alarm' },
  INSUFFICIENT_DATA: { status: 'neutral', label: 'Insufficient data' },
};

export function alarmState(state: string): { status: StatusLabelStatus; label: string } {
  return ALARM_STATES[state] ?? { status: 'neutral', label: state };
}

export function formatDateTime(value: string | null): string {
  return value ? new Date(value).toLocaleString() : '-';
}
