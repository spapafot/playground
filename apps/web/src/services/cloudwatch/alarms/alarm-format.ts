import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { formatPeriod } from '../metrics/metrics-format';
import type {
  AlarmState,
  AlarmSummary,
  AlarmType,
  AnomalyComparisonOperator,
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

/** The anomaly detection conditions, with their labels (built without a capture). */
export const ANOMALY_COMPARISON_OPERATORS: readonly {
  value: AnomalyComparisonOperator;
  label: string;
  description: string;
}[] = [
  {
    value: 'LessThanLowerOrGreaterThanUpperThreshold',
    label: 'Outside of the band',
    description: '> band or < band',
  },
  { value: 'GreaterThanUpperThreshold', label: 'Greater than the band', description: '> band' },
  { value: 'LessThanLowerThreshold', label: 'Lower than the band', description: '< band' },
];

/** "Latency outside of the band", the Conditions text of an anomaly detection alarm. */
const ANOMALY_BAND_POSITIONS: Readonly<Record<string, string>> = {
  LessThanLowerOrGreaterThanUpperThreshold: 'outside of',
  GreaterThanUpperThreshold: 'greater than',
  LessThanLowerThreshold: 'lower than',
};

export function isAnomalyComparisonOperator(value: string): value is AnomalyComparisonOperator {
  return ANOMALY_COMPARISON_OPERATORS.some((operator) => operator.value === value);
}

/** "Lower than the band", as the condition of an anomaly detection alarm is called in the form. */
export function anomalyConditionLabel(operator: AnomalyComparisonOperator): string {
  return ANOMALY_COMPARISON_OPERATORS.find(({ value }) => value === operator)?.label ?? operator;
}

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

const ALARM_TYPE_LABELS: Readonly<Record<AlarmType, string>> = {
  MetricAlarm: 'Metric alarm',
  CompositeAlarm: 'Composite alarm',
  LogAlarm: 'Log alarm',
};

export function alarmTypeLabel(type: AlarmType): string {
  return ALARM_TYPE_LABELS[type] ?? type;
}

function formatLogConditions(alarm: AlarmSummary): string {
  const aggregation = alarm.logQuery?.aggregationExpression;
  if (!aggregation || alarm.threshold === null) return '-';
  const results = alarm.datapointsToAlarm ?? alarm.evaluationPeriods;
  const noun = alarm.evaluationPeriods === 1 ? 'query result' : 'query results';
  return `${aggregation} ${comparisonSymbol(alarm.comparisonOperator)} ${alarm.threshold} for ${results} out of ${alarm.evaluationPeriods} ${noun}`;
}

/**
 * "Latency > 10 for 1 datapoints within 5 minutes", the alarm list's Conditions column; a
 * composite alarm's rule; "count(*) > 5 for 1 out of 1 query result" for a log alarm.
 */
export function formatConditions(alarm: AlarmSummary): string {
  if (alarm.type === 'CompositeAlarm') {
    return alarm.alarmRule ?? '-';
  }
  if (alarm.type === 'LogAlarm') {
    return formatLogConditions(alarm);
  }
  const query = alarm.insightsQuery;
  if ((alarm.metricName === null && !query) || alarm.period === null) {
    return '-';
  }
  // A math alarm compares its expression, which a label names when it has one
  const subject = query
    ? (query.label ?? 'Query')
    : alarm.math
      ? (alarm.math.label ?? alarm.math.expression)
      : alarm.metricName;
  const datapoints = alarm.datapointsToAlarm ?? alarm.evaluationPeriods;
  const window = formatPeriod(alarm.period * alarm.evaluationPeriods);
  const bandWidth = alarm.anomalyBandWidth;
  if (bandWidth !== null && bandWidth !== undefined) {
    const position = ANOMALY_BAND_POSITIONS[alarm.comparisonOperator] ?? 'outside of';
    return `${alarm.metricName} ${position} the band (width: ${bandWidth}) for ${datapoints} datapoints within ${window}`;
  }
  if (alarm.threshold === null) {
    return '-';
  }
  return `${subject} ${comparisonSymbol(alarm.comparisonOperator)} ${alarm.threshold} for ${datapoints} datapoints within ${window}`;
}

/** "Wall clock window (Europe/Paris)", or the default sliding window. */
export function formatEvaluationWindow(
  wallClockWindow: { timezone?: string | null } | null | undefined,
): string {
  if (!wallClockWindow) return 'Sliding window';
  return `Wall clock window (${wallClockWindow.timezone || 'UTC'})`;
}

/** "30 minutes, until data fills the evaluation window", or "-" without a warm-up. */
export function formatWarmUp(
  warmUp: { minutes: number; waitForFullPeriod: boolean } | null | undefined,
): string {
  if (!warmUp) return '-';
  const duration = `${warmUp.minutes.toLocaleString('en-US')} ${warmUp.minutes === 1 ? 'minute' : 'minutes'}`;
  return warmUp.waitForFullPeriod
    ? `${duration}, the whole period`
    : `${duration}, or until data fills the evaluation window`;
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

const ANOMALY_BAND_MOVEMENTS: Readonly<Record<AnomalyComparisonOperator, string>> = {
  LessThanLowerOrGreaterThanUpperThreshold: 'goes outside of',
  GreaterThanUpperThreshold: 'goes above',
  LessThanLowerThreshold: 'goes below',
};

/** The preview text of an anomaly detection alarm (built without a capture). */
export function describeAnomalyTrigger(
  operator: AnomalyComparisonOperator,
  datapointsToAlarm: number,
  periodSeconds: number,
  evaluationPeriods: number,
): string {
  const movement = ANOMALY_BAND_MOVEMENTS[operator];
  return `This alarm will trigger when the blue line ${movement} the band for ${datapointsToAlarm} datapoints within ${formatPeriod(periodSeconds * evaluationPeriods)}.`;
}
