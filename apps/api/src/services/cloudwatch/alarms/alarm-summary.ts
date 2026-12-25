import type {
  AlarmHistoryItem,
  CompositeAlarm,
  LogAlarm,
  MetricAlarm,
  MetricDataQuery,
} from '@aws-sdk/client-cloudwatch';
import { type MetricDimension, toMetricDimension } from '../metrics/metrics-service.js';

const DEFAULT_TREAT_MISSING_DATA = 'missing';
/** Composite alarms have no evaluation periods; this keeps the field a number for old clients. */
const COMPOSITE_EVALUATION_PERIODS = 1;

export const ALARM_TYPES = ['MetricAlarm', 'CompositeAlarm', 'LogAlarm'] as const;
export type AlarmType = (typeof ALARM_TYPES)[number];

/** A metric the math expression of an alarm uses, by its ID in the expression. */
export interface AlarmMathMetric {
  id: string;
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
  statistic: string;
}

/** The metric math of an alarm: the expression it compares with its threshold. */
export interface AlarmMath {
  /** For example m1 + m2. */
  expression: string;
  label: string | null;
  /** The metrics the expression uses; the first one is the alarm's metric. */
  metrics: AlarmMathMetric[];
}

/** The Metrics Insights query an alarm watches, such as SELECT AVG(Latency) FROM "Api". */
export interface AlarmInsightsQuery {
  query: string;
  label: string | null;
}

/** How long after an alarm is created or updated it waits before it starts to evaluate. */
export interface AlarmWarmUp {
  minutes: number;
  /** True waits the whole warm-up even when data arrives sooner. */
  waitForFullPeriod: boolean;
}

/** A log alarm's scheduled CloudWatch Logs query. */
export interface LogAlarmQuery {
  queryString: string;
  logGroupNames: string[];
  roleArn: string;
  /** rate(5 minutes), or a cron() expression. */
  scheduleExpression: string;
  /** Seconds before each run that the queried time range starts. */
  startTimeOffset: number;
  /** Seconds before each run that the queried time range ends. */
  endTimeOffset: number;
  /** How the results become the value compared with the threshold, such as count(*). */
  aggregationExpression: string;
}

/**
 * A metric, composite or log alarm. The metric fields are null (and evaluationPeriods 1) for
 * composite alarms, the composite fields null for metric alarms, so metric alarm clients that
 * predate composite alarms read the same shape. A log alarm keeps its M out of N query results
 * in datapointsToAlarm and evaluationPeriods, and its query in logQuery.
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
  /** Null for alarms on metric math other than an anomaly detection band. */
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
  /** The standard deviations of an anomaly detection band the alarm compares with. */
  anomalyBandWidth: number | null;
  /** The math expression of a metric math alarm; its first metric fills the metric fields. */
  math: AlarmMath | null;
  /** The Metrics Insights query of an alarm on one; its metric fields are null but the period. */
  insightsQuery: AlarmInsightsQuery | null;
  /**
   * A wall clock evaluation window, with its time zone (null for UTC); null for the default
   * sliding window.
   */
  wallClockWindow: { timezone: string | null } | null;
  warmUp: AlarmWarmUp | null;
  /** IN_WARM_UP while a warm-up holds the evaluation back. */
  evaluationState: string | null;
  logQuery: LogAlarmQuery | null;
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

type MetricFields = Pick<
  AlarmSummary,
  | 'namespace'
  | 'metricName'
  | 'dimensions'
  | 'statistic'
  | 'period'
  | 'unit'
  | 'anomalyBandWidth'
  | 'math'
  | 'insightsQuery'
  | 'wallClockWindow'
  | 'warmUp'
  | 'evaluationState'
>;

const NO_EVALUATION_SETTINGS = { wallClockWindow: null, warmUp: null, evaluationState: null };

function noMetricFields(): MetricFields {
  return {
    namespace: null,
    metricName: null,
    dimensions: [],
    statistic: null,
    period: null,
    unit: null,
    anomalyBandWidth: null,
    math: null,
    insightsQuery: null,
    ...NO_EVALUATION_SETTINGS,
  };
}

// ANOMALY_DETECTION_BAND(m1, 2); without a width the band is 2 standard deviations wide
const ANOMALY_BAND_PATTERN = /^\s*ANOMALY_DETECTION_BAND\(\s*(\w+)\s*(?:,\s*([\d.]+)\s*)?\)\s*$/;
const DEFAULT_ANOMALY_BAND_WIDTH = 2;

/**
 * The metric an alarm on ANOMALY_DETECTION_BAND(m1, width) watches, read from its Metrics: the
 * band of the threshold metric and the metric it is drawn around. Null for other metric math.
 */
export function anomalyDetectionMetric(
  alarm: MetricAlarm,
): { query: MetricDataQuery; bandWidth: number } | null {
  const band = alarm.Metrics?.find((query) => query.Id === alarm.ThresholdMetricId);
  const match = ANOMALY_BAND_PATTERN.exec(band?.Expression ?? '');
  if (!match) return null;
  const [, metricId, width] = match;
  const query = alarm.Metrics?.find((candidate) => candidate.Id === metricId);
  const bandWidth = width === undefined ? DEFAULT_ANOMALY_BAND_WIDTH : Number(width);
  return query?.MetricStat?.Metric && Number.isFinite(bandWidth) ? { query, bandWidth } : null;
}

/**
 * The math of an alarm whose Metrics are metrics plus one expression that returns data, as
 * Playground and the console build them. Null for other Metrics, such as a Metrics Insights query.
 */
export function alarmMath(
  alarm: MetricAlarm,
): { math: AlarmMath; firstQuery: MetricDataQuery } | null {
  const queries = alarm.Metrics ?? [];
  const returned = queries.filter((query) => query.ReturnData ?? true);
  const [expressionQuery] = returned;
  if (returned.length !== 1 || !expressionQuery?.Expression) return null;
  const metricQueries = queries.filter((query) => query !== expressionQuery);
  const metrics: AlarmMathMetric[] = [];
  for (const query of metricQueries) {
    const metric = query.MetricStat?.Metric;
    if (!query.Id || !metric?.Namespace || !metric.MetricName || !query.MetricStat?.Stat) {
      return null;
    }
    metrics.push({
      id: query.Id,
      namespace: metric.Namespace,
      metricName: metric.MetricName,
      dimensions: (metric.Dimensions ?? []).map(toMetricDimension),
      statistic: query.MetricStat.Stat,
    });
  }
  const [firstQuery] = metricQueries;
  if (!firstQuery) return null;
  return {
    math: { expression: expressionQuery.Expression, label: expressionQuery.Label ?? null, metrics },
    firstQuery,
  };
}

// Metrics Insights queries are SELECT statements; math expressions never start with SELECT
const INSIGHTS_QUERY_PATTERN = /^\s*SELECT\b/i;

/**
 * The query of an alarm whose Metrics are one Metrics Insights query that returns data, as
 * Playground and the console build them. Null for anything else.
 */
export function alarmInsightsQuery(alarm: MetricAlarm): MetricDataQuery | null {
  const queries = alarm.Metrics ?? [];
  const [query] = queries;
  if (queries.length !== 1 || !query || query.ReturnData === false) return null;
  return query.Expression && INSIGHTS_QUERY_PATTERN.test(query.Expression) ? query : null;
}

function metricQueryFields(
  query: MetricDataQuery,
): Omit<MetricFields, 'anomalyBandWidth' | 'math' | 'insightsQuery'> {
  const stat = query.MetricStat;
  return {
    namespace: stat?.Metric?.Namespace ?? null,
    metricName: stat?.Metric?.MetricName ?? null,
    dimensions: (stat?.Metric?.Dimensions ?? []).map(toMetricDimension),
    statistic: stat?.Stat ?? null,
    period: stat?.Period ?? null,
    unit: stat?.Unit ?? null,
    ...NO_EVALUATION_SETTINGS,
  };
}

function evaluationSettings(
  alarm: MetricAlarm,
): Pick<MetricFields, 'wallClockWindow' | 'warmUp' | 'evaluationState'> {
  const wallClock = alarm.EvaluationWindow?.WallClockWindow;
  const warmUp = alarm.WarmUpConfiguration;
  return {
    wallClockWindow: wallClock ? { timezone: wallClock.Timezone || null } : null,
    warmUp:
      warmUp?.WarmUpPeriodDurationInMinutes !== undefined
        ? {
            minutes: warmUp.WarmUpPeriodDurationInMinutes,
            waitForFullPeriod: warmUp.OnlyStartEvaluatingAfterWarmUpPeriodEnds ?? false,
          }
        : null,
    evaluationState: alarm.EvaluationState ?? null,
  };
}

function metricFields(alarm: MetricAlarm): MetricFields {
  const evaluation = evaluationSettings(alarm);
  const anomaly = anomalyDetectionMetric(alarm);
  if (anomaly) {
    return {
      ...metricQueryFields(anomaly.query),
      anomalyBandWidth: anomaly.bandWidth,
      math: null,
      insightsQuery: null,
      ...evaluation,
    };
  }
  const insightsQuery = alarmInsightsQuery(alarm);
  if (insightsQuery?.Expression) {
    return {
      ...noMetricFields(),
      period: insightsQuery.Period ?? null,
      insightsQuery: { query: insightsQuery.Expression, label: insightsQuery.Label ?? null },
      ...evaluation,
    };
  }
  const math = alarmMath(alarm);
  if (math) {
    return {
      ...metricQueryFields(math.firstQuery),
      anomalyBandWidth: null,
      math: math.math,
      insightsQuery: null,
      ...evaluation,
    };
  }
  return {
    namespace: alarm.Namespace ?? null,
    metricName: alarm.MetricName ?? null,
    dimensions: (alarm.Dimensions ?? []).map(toMetricDimension),
    statistic: alarm.Statistic ?? alarm.ExtendedStatistic ?? null,
    period: alarm.Period ?? null,
    unit: alarm.Unit ?? null,
    anomalyBandWidth: null,
    math: null,
    insightsQuery: null,
    ...evaluation,
  };
}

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
    ...metricFields(alarm),
    evaluationPeriods: alarm.EvaluationPeriods ?? 1,
    datapointsToAlarm: alarm.DatapointsToAlarm ?? null,
    threshold: alarm.Threshold ?? null,
    comparisonOperator: alarm.ComparisonOperator ?? '',
    treatMissingData: alarm.TreatMissingData ?? DEFAULT_TREAT_MISSING_DATA,
    ...NO_COMPOSITE_FIELDS,
    logQuery: null,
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
    ...noMetricFields(),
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
    logQuery: null,
  };
}

export function toLogAlarmSummary(alarm: LogAlarm): AlarmSummary {
  const query = alarm.ScheduledQueryConfiguration;
  const evaluated = alarm.QueryResultsToEvaluate ?? 1;
  return {
    name: alarm.AlarmName ?? '',
    arn: alarm.AlarmArn ?? '',
    type: 'LogAlarm',
    description: alarm.AlarmDescription || null,
    state: alarm.StateValue ?? 'INSUFFICIENT_DATA',
    stateReason: alarm.StateReason ?? null,
    stateUpdatedTimestamp: toIsoTime(alarm.StateUpdatedTimestamp),
    configurationUpdatedTimestamp: toIsoTime(alarm.AlarmConfigurationUpdatedTimestamp),
    actionsEnabled: alarm.ActionsEnabled ?? true,
    alarmActions: alarm.AlarmActions ?? [],
    okActions: alarm.OKActions ?? [],
    insufficientDataActions: alarm.InsufficientDataActions ?? [],
    ...noMetricFields(),
    evaluationPeriods: evaluated,
    datapointsToAlarm: alarm.QueryResultsToAlarm ?? evaluated,
    threshold: alarm.Threshold ?? null,
    comparisonOperator: alarm.ComparisonOperator ?? '',
    treatMissingData: alarm.TreatMissingData ?? DEFAULT_TREAT_MISSING_DATA,
    ...NO_COMPOSITE_FIELDS,
    logQuery: {
      queryString: query?.QueryString ?? '',
      logGroupNames: query?.LogGroupIdentifiers ?? [],
      roleArn: query?.ScheduledQueryRoleARN ?? '',
      scheduleExpression: query?.ScheduleConfiguration?.ScheduleExpression ?? '',
      startTimeOffset: query?.ScheduleConfiguration?.StartTimeOffset ?? 0,
      endTimeOffset: query?.ScheduleConfiguration?.EndTimeOffset ?? 0,
      aggregationExpression: query?.AggregationExpression ?? '',
    },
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
