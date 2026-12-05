import {
  type CloudWatchClient,
  type Dimension,
  GetMetricDataCommand,
  type Metric,
  type MetricDataQuery as SdkMetricDataQuery,
  type MetricDataResult,
  paginateListMetrics,
} from '@aws-sdk/client-cloudwatch';

/** The browser lists every metric at once; this keeps one request bounded. */
export const MAX_LISTED_METRICS = 10_000;

export interface MetricDimension {
  name: string;
  value: string;
}

export interface MetricSummary {
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
}

export interface MetricDataQuery {
  id: string;
  namespace: string;
  metricName: string;
  dimensions: MetricDimension[];
  stat: string;
  /** Seconds. */
  period: number;
  label?: string;
}

export interface MetricDataInput {
  startTime: Date;
  endTime: Date;
  queries: MetricDataQuery[];
}

export interface MetricPoint {
  timestamp: string;
  value: number;
}

/** The shape every Playground route that returns metric data answers with. */
export interface MetricSeries {
  id: string;
  label: string;
  /** Ascending by time. */
  points: MetricPoint[];
}

export function toMetricDimension(dimension: Dimension): MetricDimension {
  return { name: dimension.Name ?? '', value: dimension.Value ?? '' };
}

export function toSdkDimensions(dimensions: readonly MetricDimension[]): Dimension[] {
  return dimensions.map((dimension) => ({ Name: dimension.name, Value: dimension.value }));
}

export function toMetricSummary(metric: Metric): MetricSummary {
  return {
    namespace: metric.Namespace ?? '',
    metricName: metric.MetricName ?? '',
    dimensions: (metric.Dimensions ?? []).map(toMetricDimension),
  };
}

function toSdkQuery(query: MetricDataQuery): SdkMetricDataQuery {
  return {
    Id: query.id,
    Label: query.label,
    ReturnData: true,
    MetricStat: {
      Metric: {
        Namespace: query.namespace,
        MetricName: query.metricName,
        Dimensions: toSdkDimensions(query.dimensions),
      },
      Period: query.period,
      Stat: query.stat,
    },
  };
}

function toMetricPoints(result: MetricDataResult): MetricPoint[] {
  const timestamps = result.Timestamps ?? [];
  const values = result.Values ?? [];
  return timestamps.map((timestamp, index) => ({
    timestamp: timestamp.toISOString(),
    value: values[index] ?? 0,
  }));
}

function byTimestamp(first: MetricPoint, second: MetricPoint): number {
  return first.timestamp.localeCompare(second.timestamp);
}

export function createMetricsService(getClient: () => CloudWatchClient) {
  async function listMetrics(namespace?: string): Promise<MetricSummary[]> {
    const metrics: MetricSummary[] = [];
    const pages = paginateListMetrics(
      { client: getClient(), stopOnSameToken: true },
      { Namespace: namespace },
    );
    for await (const page of pages) {
      metrics.push(...(page.Metrics ?? []).map(toMetricSummary));
      if (metrics.length >= MAX_LISTED_METRICS) break;
    }
    return metrics.slice(0, MAX_LISTED_METRICS);
  }

  /** One series per query, in query order, whether or not it has datapoints. */
  async function getMetricData(input: MetricDataInput): Promise<MetricSeries[]> {
    const pointsById = new Map<string, MetricPoint[]>();
    const labelsById = new Map<string, string>();
    let nextToken: string | undefined;
    let sentToken: string | undefined;
    do {
      sentToken = nextToken;
      const response = await getClient().send(
        new GetMetricDataCommand({
          StartTime: input.startTime,
          EndTime: input.endTime,
          ScanBy: 'TimestampAscending',
          MetricDataQueries: input.queries.map(toSdkQuery),
          NextToken: nextToken,
        }),
      );
      for (const result of response.MetricDataResults ?? []) {
        const id = result.Id ?? '';
        pointsById.set(id, [...(pointsById.get(id) ?? []), ...toMetricPoints(result)]);
        if (result.Label) labelsById.set(id, result.Label);
      }
      nextToken = response.NextToken;
      // A server that answers the token it was sent would otherwise loop forever
    } while (nextToken && nextToken !== sentToken);

    return input.queries.map((query) => ({
      id: query.id,
      label: query.label ?? labelsById.get(query.id) ?? query.metricName,
      // Sorted again because pages are merged, and ScanBy is only a request to the server
      points: [...(pointsById.get(query.id) ?? [])].sort(byTimestamp),
    }));
  }

  return { listMetrics, getMetricData };
}

export type MetricsService = ReturnType<typeof createMetricsService>;
