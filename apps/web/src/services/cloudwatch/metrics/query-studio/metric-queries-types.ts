export type MetricQueryType = 'SQL' | 'PROMQL' | 'METRIC_MATH';

export interface MetricQuerySummary {
  id: string;
  /** "team/web/latency": the folders and the name. */
  path: string;
  type: string;
  updatedAt: string | null;
}

export interface MetricQueryDefinition extends MetricQuerySummary {
  arn: string;
  expression: string;
  createdAt: string | null;
}

/** The settings of a saved query that its edits started from, as they were stored. */
export type LoadedMetricQuery = Pick<MetricQueryDefinition, 'path' | 'expression' | 'type'>;

export interface MetricQueryInput {
  path: string;
  expression: string;
  type: MetricQueryType;
}
