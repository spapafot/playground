import { isStatistic } from '../../metrics/metrics-format';
import type { MetricDataQuery } from '../../metrics/metrics-types';
import type { AlarmMathMetric, AlarmSummary, MetricAlarmSettings } from '../alarms-types';

/** The periods a wall clock window aligns to: 1 minute, 5 minutes, 1 hour, 1 day, 1 week. */
export const WALL_CLOCK_PERIODS: readonly number[] = [60, 300, 3600, 86_400, 604_800];
export const MAX_WARM_UP_MINUTES = 2880;
const DEFAULT_WARM_UP_MINUTES = '30';
/** The ID PutMetricAlarm gets for the expression; metric IDs may not take it. */
export const MATH_EXPRESSION_ID = 'e1';
export const MAIN_METRIC_ID = 'm1';
const MAX_MATH_METRICS = 10;
const MINUTES_PER_HOUR = 60;
const OFFSET_STEP_MINUTES = 5;
// Java's ZoneOffset range, which CloudWatch checks offsets against
const MAX_OFFSET_HOURS = 18;

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const OFFSET_PATTERN = /^(?:UTC)?([+-])(\d{2}):(\d{2})$/;
// Quoted text in an expression, such as the search of SEARCH('{AWS/EC2} CPU', 'Average', 60)
const QUOTED_TEXT = /'[^']*'|"[^"]*"/g;
// Metric IDs start with a lower-case letter; functions such as SUM( and METRICS( are upper case
const IDENTIFIER = /\b[a-z][a-zA-Z0-9_]*\b(?!\s*\()/g;

export type EvaluationWindowType = 'sliding' | 'wallClock';

/** The math, evaluation window and warm-up of a metric alarm, as the wizard edits them. */
export interface AlarmEvaluationValues {
  /** Null for an alarm on the metric itself. */
  math: MathValues | null;
  evaluationWindow: EvaluationWindowType;
  /** Empty for UTC. */
  timezone: string;
  warmUp: boolean;
  warmUpMinutesText: string;
  warmUpWaitForFullPeriod: boolean;
}

export interface MathValues {
  /** The ID of the alarm's metric (the one chosen with Select metric) in the expression. */
  mainMetricId: string;
  expression: string;
  label: string;
  /** More metrics the expression uses, with their own IDs and statistics. */
  otherMetrics: AlarmMathMetric[];
}

export interface EvaluationErrors {
  expression?: string;
  mathMetrics?: string;
  evaluationWindow?: string;
  timezone?: string;
  warmUp?: string;
}

export function createEvaluationValues(): AlarmEvaluationValues {
  return {
    math: null,
    evaluationWindow: 'sliding',
    timezone: '',
    warmUp: false,
    warmUpMinutesText: DEFAULT_WARM_UP_MINUTES,
    warmUpWaitForFullPeriod: false,
  };
}

export function createMathValues(): MathValues {
  return {
    mainMetricId: MAIN_METRIC_ID,
    expression: `${MAIN_METRIC_ID} * 1`,
    label: '',
    otherMetrics: [],
  };
}

/** The wizard's math, window and warm-up of an existing alarm. */
export function evaluationValuesFrom(alarm: AlarmSummary): AlarmEvaluationValues {
  const initial = createEvaluationValues();
  const [mainMetric, ...otherMetrics] = alarm.math?.metrics ?? [];
  return {
    math:
      alarm.math && mainMetric
        ? {
            mainMetricId: mainMetric.id,
            expression: alarm.math.expression,
            label: alarm.math.label ?? '',
            otherMetrics,
          }
        : null,
    evaluationWindow: alarm.wallClockWindow ? 'wallClock' : 'sliding',
    timezone: alarm.wallClockWindow?.timezone ?? '',
    warmUp: Boolean(alarm.warmUp),
    warmUpMinutesText: alarm.warmUp ? String(alarm.warmUp.minutes) : initial.warmUpMinutesText,
    warmUpWaitForFullPeriod: alarm.warmUp?.waitForFullPeriod ?? false,
  };
}

/** The next free metric ID: m2, m3, ... */
export function nextMetricId(math: MathValues): string {
  const taken = new Set([math.mainMetricId, ...math.otherMetrics.map((metric) => metric.id)]);
  let number = 1;
  while (taken.has(`m${number}`)) number += 1;
  return `m${number}`;
}

/** The metric IDs the expression names; quoted text and function names are left out. */
export function expressionMetricIds(expression: string): string[] {
  const unquoted = expression.replace(QUOTED_TEXT, ' ');
  return [...new Set(unquoted.match(IDENTIFIER) ?? [])];
}

function isWholeMinutes(text: string): boolean {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) return false;
  const minutes = Number(trimmed);
  return minutes >= 1 && minutes <= MAX_WARM_UP_MINUTES;
}

/**
 * A time zone CloudWatch takes for a wall clock window: an IANA name, UTC, or a UTC offset such
 * as +05:30 or UTC+05:30. Offsets go in steps of 5 minutes.
 */
export function isWallClockTimezone(text: string): boolean {
  const timezone = text.trim();
  if (timezone === '') return true;
  const offset = OFFSET_PATTERN.exec(timezone);
  if (offset) {
    const hours = Number(offset[2]);
    const minutes = Number(offset[3]);
    return (
      hours <= MAX_OFFSET_HOURS && minutes < MINUTES_PER_HOUR && minutes % OFFSET_STEP_MINUTES === 0
    );
  }
  if (!timezone.includes('/') && timezone !== 'UTC') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * `storedMetrics` are the other metrics of the expression of an edited alarm. An alarm made
 * elsewhere can hold a statistic that this form does not know, such as tm99, which stays.
 */
export function validateEvaluation(
  values: AlarmEvaluationValues,
  period: number,
  isMetricAlarm: boolean,
  storedMetrics: readonly AlarmMathMetric[] = [],
): EvaluationErrors {
  const errors: EvaluationErrors = {};
  if (!isMetricAlarm) return errors;
  const { math } = values;
  const isKnownStatistic = ({ id, statistic }: AlarmMathMetric) =>
    isStatistic(statistic.trim()) ||
    storedMetrics.some((stored) => stored.id === id && stored.statistic === statistic);
  if (math) {
    const ids = [math.mainMetricId, ...math.otherMetrics.map((metric) => metric.id)];
    const unknown = expressionMetricIds(math.expression).filter((id) => !ids.includes(id));
    if (math.expression.trim() === '') {
      errors.expression = 'Enter an expression, for example m1 * 100.';
    } else if (unknown.length > 0) {
      errors.expression = `The expression uses ${unknown.join(', ')}, which ${unknown.length === 1 ? 'is not a metric' : 'are not metrics'} of this alarm.`;
    }
    if (math.otherMetrics.length + 1 > MAX_MATH_METRICS) {
      errors.mathMetrics = `An expression can use up to ${MAX_MATH_METRICS} metrics.`;
    } else if (!math.otherMetrics.every(isKnownStatistic)) {
      errors.mathMetrics = 'Enter a statistic such as Average, Sum or p90 for each metric.';
    }
  }
  if (values.evaluationWindow === 'wallClock') {
    if (!WALL_CLOCK_PERIODS.includes(period)) {
      errors.evaluationWindow =
        'Wall clock windows need a period of 1 minute, 5 minutes, 1 hour, 1 day or 1 week.';
    }
    if (!isWallClockTimezone(values.timezone)) {
      errors.timezone =
        'Enter a time zone such as Europe/Paris, or an offset such as +05:30 in steps of 5 minutes.';
    }
  }
  if (values.warmUp && !isWholeMinutes(values.warmUpMinutesText)) {
    errors.warmUp = `Enter a whole number of minutes from 1 to ${MAX_WARM_UP_MINUTES.toLocaleString('en-US')}.`;
  }
  return errors;
}

/** The math, window and warm-up of a metric alarm's settings. Call after validating. */
export function toEvaluationSettings(
  values: AlarmEvaluationValues,
  mainMetric: Omit<AlarmMathMetric, 'id'>,
): Pick<MetricAlarmSettings, 'math' | 'wallClockWindow' | 'warmUp'> {
  const { math } = values;
  const label = math?.label.trim() ?? '';
  return {
    ...(math
      ? {
          math: {
            expression: math.expression.trim(),
            ...(label ? { label } : {}),
            metrics: [
              { id: math.mainMetricId, ...mainMetric },
              ...math.otherMetrics.map((metric) => ({
                ...metric,
                statistic: metric.statistic.trim(),
              })),
            ],
          },
        }
      : {}),
    ...(values.evaluationWindow === 'wallClock'
      ? { wallClockWindow: values.timezone.trim() ? { timezone: values.timezone.trim() } : {} }
      : {}),
    ...(values.warmUp
      ? {
          warmUp: {
            minutes: Number(values.warmUpMinutesText.trim()),
            waitForFullPeriod: values.warmUpWaitForFullPeriod,
          },
        }
      : {}),
  };
}

/** The queries that graph a math alarm's expression: its metrics feed the expression. */
export function mathGraphQueries(
  math: { expression: string; label?: string | null; metrics: readonly AlarmMathMetric[] },
  period: number,
): MetricDataQuery[] {
  return [
    ...math.metrics.map((metric) => ({
      id: metric.id,
      namespace: metric.namespace,
      metricName: metric.metricName,
      dimensions: metric.dimensions,
      stat: metric.statistic,
      period,
      returnData: false,
    })),
    {
      id: MATH_EXPRESSION_ID,
      expression: math.expression,
      label: math.label || math.expression,
      returnData: true,
    },
  ];
}
