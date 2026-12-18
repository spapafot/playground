import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { formatPeriod } from '../metrics/metrics-format';
import type {
  AlarmState,
  AlarmSummary,
  AlarmType,
  ComparisonOperator,
  TreatMissingData,
} from './alarms-types';

export const ALARM_STATES: readonly AlarmState[] = ['ALARM', 'OK', 'INSUFFICIENT_DATA'];

interface AlarmStateDisplay {
  label: string;
  /** The side nav counters use these icons: warning, success and in-progress. */
  statusType: StatusIndicatorProps.Type;
  counterLabel: string;
  /** The notification trigger names of the console's "Configure actions" step. */
  triggerLabel: string;
}

export const ALARM_STATE_DISPLAY: Readonly<Record<AlarmState, AlarmStateDisplay>> = {
  ALARM: {
    label: 'In alarm',
    statusType: 'warning',
    counterLabel: 'Number of alarms in alarm status',
    triggerLabel: 'In alarm',
  },
  OK: {
    label: 'OK',
    statusType: 'success',
    counterLabel: 'Number of alarms in OK status',
    triggerLabel: 'OK',
  },
  INSUFFICIENT_DATA: {
    label: 'Insufficient data',
    statusType: 'in-progress',
    counterLabel: 'Number of alarms with insufficient alarm data',
    triggerLabel: 'Insufficient data',
  },
};

export function isAlarmState(value: string | null | undefined): value is AlarmState {
  return value === 'OK' || value === 'ALARM' || value === 'INSUFFICIENT_DATA';
}

export function alarmStateDisplay(state: string): AlarmStateDisplay {
  return isAlarmState(state) ? ALARM_STATE_DISPLAY[state] : ALARM_STATE_DISPLAY.INSUFFICIENT_DATA;
}

/** The four static conditions, with the console's option labels. */
export const COMPARISON_OPERATORS: readonly {
  value: ComparisonOperator;
  label: string;
  symbol: string;
  /** "goes above" in the preview sentence. */
  movement: string;
}[] = [
  {
    value: 'GreaterThanThreshold',
    label: 'Greater',
    symbol: '>',
    movement: 'goes above',
  },
  {
    value: 'GreaterThanOrEqualToThreshold',
    label: 'Greater/Equal',
    symbol: '>=',
    movement: 'goes above or is equal to',
  },
  {
    value: 'LessThanOrEqualToThreshold',
    label: 'Lower/Equal',
    symbol: '<=',
    movement: 'goes below or is equal to',
  },
  {
    value: 'LessThanThreshold',
    label: 'Lower',
    symbol: '<',
    movement: 'goes below',
  },
];

export function comparisonSymbol(operator: string): string {
  return COMPARISON_OPERATORS.find((candidate) => candidate.value === operator)?.symbol ?? operator;
}

/** Labels for TreatMissingData (convention: only the first one was captured). */
export const TREAT_MISSING_DATA_OPTIONS: readonly { value: TreatMissingData; label: string }[] = [
  { value: 'missing', label: 'Treat missing data as missing' },
  { value: 'notBreaching', label: 'Treat missing data as good (not breaching threshold)' },
  { value: 'breaching', label: 'Treat missing data as bad (breaching threshold)' },
  { value: 'ignore', label: 'Treat missing data as ignore (maintain the alarm state)' },
];

export function treatMissingDataLabel(value: string): string {
  return TREAT_MISSING_DATA_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export function alarmTypeLabel(type: AlarmType): string {
  return type === 'CompositeAlarm' ? 'Composite alarm' : 'Metric alarm';
}

/**
 * "Latency > 10 for 1 datapoints within 5 minutes", the alarm list's Conditions column; a
 * composite alarm's rule.
 */
export function formatConditions(alarm: AlarmSummary): string {
  if (alarm.type === 'CompositeAlarm') {
    return alarm.alarmRule ?? '-';
  }
  if (alarm.metricName === null || alarm.threshold === null || alarm.period === null) {
    return '-';
  }
  const datapoints = alarm.datapointsToAlarm ?? alarm.evaluationPeriods;
  const window = formatPeriod(alarm.period * alarm.evaluationPeriods);
  return `${alarm.metricName} ${comparisonSymbol(alarm.comparisonOperator)} ${alarm.threshold} for ${datapoints} datapoints within ${window}`;
}

export function hasActions(alarm: AlarmSummary): boolean {
  return (
    alarm.alarmActions.length + alarm.okActions.length + alarm.insufficientDataActions.length > 0
  );
}

/** The Actions column (convention): whether notifications would be sent on a state change. */
export function formatActionsStatus(alarm: AlarmSummary): string {
  if (!hasActions(alarm)) {
    return 'No actions';
  }
  return alarm.actionsEnabled ? 'Actions enabled' : 'Actions disabled';
}

/** The text above the alarm preview chart, as in the console's create alarm step. */
export function describeAlarmTrigger(
  operator: ComparisonOperator,
  datapointsToAlarm: number,
  periodSeconds: number,
  evaluationPeriods: number,
): string {
  const movement =
    COMPARISON_OPERATORS.find((candidate) => candidate.value === operator)?.movement ??
    'goes above';
  return `This alarm will trigger when the blue line ${movement} the red line for ${datapointsToAlarm} datapoints within ${formatPeriod(periodSeconds * evaluationPeriods)}.`;
}
