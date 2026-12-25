import type { Metric, MetricAlarm, MetricDataQuery } from '@aws-sdk/client-cloudwatch';
import { toSdkDimensions } from '../metrics/metrics-service.js';
import {
  alarmInsightsQuery,
  alarmMath,
  anomalyDetectionMetric,
  toAlarmSummary,
} from './alarm-summary.js';
import type { MathSettings, MetricAlarmSettings, QueryAlarmSettings } from './alarms-service.js';

/** The ID of the expression a metric math alarm compares with its threshold. */
export const MATH_EXPRESSION_ID = 'e1';
/** The ID PutMetricAlarm gets for an alarm's Metrics Insights query, as in the console. */
export const INSIGHTS_QUERY_ID = 'q1';
const ANOMALY_METRIC_ID = 'm1';
const ANOMALY_BAND_ID = 'ad1';

/** The fields of PutMetricAlarm that hold the queries of an alarm. */
type AlarmQueries = Pick<MetricAlarm, 'Metrics' | 'ThresholdMetricId'>;

function returnsData(query: MetricDataQuery): boolean {
  return query.ReturnData ?? true;
}

/** The unit of the metric that an alarm watches, if that is still this metric. */
export function storedUnit(
  alarm: MetricAlarm | undefined,
  { Namespace, MetricName }: Pick<Metric, 'Namespace' | 'MetricName'>,
): MetricAlarm['Unit'] {
  if (!alarm) return undefined;
  const { namespace, metricName, unit } = toAlarmSummary(alarm);
  const isSameMetric = namespace === Namespace && metricName === MetricName;
  return isSameMetric ? ((unit ?? undefined) as MetricAlarm['Unit']) : undefined;
}

/**
 * What the stored queries of an alarm hold and Playground has no field for stays: the label, the
 * account, the unit and an own period. A query that now reads another metric starts without them.
 * The queries that share the period of the alarm follow it to the new `period`.
 */
function withStoredFields(
  query: MetricDataQuery,
  period: number,
  alarm: MetricAlarm | undefined,
): MetricDataQuery {
  if (!alarm) return query;
  const stored = alarm.Metrics?.find(({ Id }) => Id === query.Id);
  const alarmPeriod = toAlarmSummary(alarm).period;
  const keptPeriod = (own: number | undefined) => (own === alarmPeriod ? period : own);
  const { MetricStat } = query;
  const metric = MetricStat?.Metric;
  if (!metric) {
    return stored && !stored.MetricStat
      ? { ...query, AccountId: stored.AccountId, Period: keptPeriod(stored.Period) }
      : query;
  }
  const storedMetric = stored?.MetricStat?.Metric;
  const isSameMetric =
    storedMetric?.Namespace === metric.Namespace && storedMetric?.MetricName === metric.MetricName;
  if (!stored?.MetricStat || !isSameMetric) {
    return { ...query, MetricStat: { ...MetricStat, Unit: storedUnit(alarm, metric) } };
  }
  return {
    ...query,
    Label: stored.Label,
    AccountId: stored.AccountId,
    MetricStat: {
      ...MetricStat,
      Unit: stored.MetricStat.Unit,
      Period: keptPeriod(stored.MetricStat.Period),
    },
  };
}

/**
 * The metric and its band, as the console builds an anomaly detection alarm: the alarm compares
 * m1 with ANOMALY_DETECTION_BAND(m1, width), and the emulator trains a detector for m1.
 */
export function anomalyDetectionQueries(
  settings: MetricAlarmSettings,
  bandWidth: number,
  current?: MetricAlarm,
): AlarmQueries {
  const stored = current && anomalyDetectionMetric(current);
  const metricId = stored?.query.Id ?? ANOMALY_METRIC_ID;
  const bandId = (stored && current.ThresholdMetricId) ?? ANOMALY_BAND_ID;
  const storedBand = stored && current.Metrics?.find(({ Id }) => Id === bandId);
  const isSameMetric = stored?.query.MetricStat?.Metric?.MetricName === settings.metricName;
  return {
    Metrics: [
      withStoredFields(
        {
          Id: metricId,
          ReturnData: true,
          MetricStat: {
            Metric: {
              Namespace: settings.namespace,
              MetricName: settings.metricName,
              Dimensions: toSdkDimensions(settings.dimensions),
            },
            Period: settings.period,
            Stat: settings.statistic,
          },
        },
        settings.period,
        current,
      ),
      {
        Id: bandId,
        Expression: `ANOMALY_DETECTION_BAND(${metricId}, ${bandWidth})`,
        Label: isSameMetric && storedBand ? storedBand.Label : `${settings.metricName} (expected)`,
        ReturnData: true,
      },
    ],
    ThresholdMetricId: bandId,
  };
}

/** The metrics of a metric math alarm, which only feed its expression, and the expression. */
export function mathQueries(
  math: MathSettings,
  period: number,
  current?: MetricAlarm,
): AlarmQueries {
  const storedId = current && alarmMath(current) && current.Metrics?.find(returnsData)?.Id;
  const isIdTaken = math.metrics.some(({ id }) => id === storedId);
  const queries: MetricDataQuery[] = [
    ...math.metrics.map((metric) => ({
      Id: metric.id,
      ReturnData: false,
      MetricStat: {
        Metric: {
          Namespace: metric.namespace,
          MetricName: metric.metricName,
          Dimensions: toSdkDimensions(metric.dimensions),
        },
        Period: period,
        Stat: metric.statistic,
      },
    })),
    {
      Id: storedId && !isIdTaken ? storedId : MATH_EXPRESSION_ID,
      Expression: math.expression,
      Label: math.label || undefined,
      ReturnData: true,
    },
  ];
  return { Metrics: queries.map((query) => withStoredFields(query, period, current)) };
}

/** The one Metrics Insights query of an alarm. */
export function insightsQueries(settings: QueryAlarmSettings, current?: MetricAlarm): AlarmQueries {
  const stored = current && alarmInsightsQuery(current);
  const query: MetricDataQuery = {
    Id: stored?.Id ?? INSIGHTS_QUERY_ID,
    Expression: settings.query,
    Label: settings.label || undefined,
    Period: settings.period,
    ReturnData: true,
  };
  return { Metrics: [stored ? withStoredFields(query, settings.period, current) : query] };
}
