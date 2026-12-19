import type { MetricSeries } from '../../../components/MetricChart';

export interface MetricDimension {
  name: string;
  value: string;
}

/** A metric as ListMetrics returns it: the namespace, name and one set of dimension values. */
export interface MetricSummary {
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
}

/** A metric on a graph, with the statistic and period it is drawn with. */
export interface GraphedMetric extends MetricSummary {
  stat: string;
  /** Seconds. */
  period: number;
}

export interface MetricStatQuery extends GraphedMetric {
  id: string;
  label?: string;
  /** False keeps a metric off the graph when only a math expression uses it. */
  returnData?: boolean;
}

/** Metric math, a SEARCH() expression or a Metrics Insights (SQL) query. */
export interface MetricExpressionQuery {
  id: string;
  expression: string;
  /** Seconds; Metrics Insights queries need one. */
  period?: number;
  label?: string;
  returnData?: boolean;
}

export type MetricDataQuery = MetricStatQuery | MetricExpressionQuery;

export interface MetricUnitsRequest {
  startTime: string;
  endTime: string;
  metrics: MetricSummary[];
}

export interface MetricDataRequest {
  startTime: string;
  endTime: string;
  queries: MetricDataQuery[];
}

/** A series with the notes CloudWatch returned for it, such as a data source's error. */
export interface GraphSeries extends MetricSeries {
  messages?: string[];
}

export interface MetricDataResult {
  series: GraphSeries[];
  startTime: Date;
  endTime: Date;
}
