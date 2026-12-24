export type MetricStreamOutputFormat = 'json' | 'opentelemetry1.0' | 'opentelemetry0.7';

/** "all": every metric; "include" and "exclude" use the namespace filters. */
export type MetricStreamFilterMode = 'all' | 'include' | 'exclude';

export interface MetricStreamNamespaceFilter {
  namespace: string;
  /** Empty: every metric of the namespace. */
  metricNames: string[];
}

export interface MetricStreamAdditionalStatistics {
  namespace: string;
  metricName: string;
  /** Percentiles and the other extended statistics, such as "p99". */
  statistics: string[];
}

export interface MetricStreamSummary {
  name: string;
  arn: string;
  /** "running" or "stopped". */
  state: string;
  outputFormat: string;
  firehoseArn: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MetricStreamDetail extends MetricStreamSummary {
  roleArn: string;
  filterMode: MetricStreamFilterMode;
  filters: MetricStreamNamespaceFilter[];
  additionalStatistics: MetricStreamAdditionalStatistics[];
  tags: Record<string, string>;
}

/** An existing role, or the name of a new role that the API creates first. */
export type MetricStreamRole = { roleArn: string } | { newRoleName: string };

export interface MetricStreamSettings {
  firehoseArn: string;
  role: MetricStreamRole;
  outputFormat: MetricStreamOutputFormat;
  filterMode: MetricStreamFilterMode;
  filters: MetricStreamNamespaceFilter[];
  additionalStatistics: MetricStreamAdditionalStatistics[];
}

/** Only what differs between the two is saved. */
export interface MetricStreamEdit {
  settings: MetricStreamSettings;
  /** The settings that the form was opened with. */
  loaded: MetricStreamSettings;
}

export interface CreateMetricStreamInput extends MetricStreamSettings {
  name: string;
  tags?: Record<string, string>;
}
