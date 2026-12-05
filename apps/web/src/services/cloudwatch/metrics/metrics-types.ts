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

export interface MetricDataQuery extends GraphedMetric {
  id: string;
  label?: string;
}

export interface MetricDataRequest {
  startTime: string;
  endTime: string;
  queries: MetricDataQuery[];
}

export interface MetricDataResult {
  series: MetricSeries[];
  startTime: Date;
  endTime: Date;
}
