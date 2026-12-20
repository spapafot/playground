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

export interface MetricQueryInput {
  path: string;
  expression: string;
  type: MetricQueryType;
}
