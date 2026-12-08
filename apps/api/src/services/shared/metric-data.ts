import {
  type CloudWatchClient,
  type Dimension,
  GetMetricDataCommand,
  type MetricDataResult,
} from '@aws-sdk/client-cloudwatch';

/** One datapoint of a metric, timestamp as ISO text. */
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

export interface MetricWindow {
  startTime: Date;
  endTime: Date;
  /** Seconds GetMetricData aggregates by. */
  period: number;
}

/** One graphed series: a metric of the namespace and the statistic it is aggregated by. */
export interface MetricDefinition {
  id: string;
  label: string;
  metricName: string;
  stat: string;
}

export interface ResourceMetricsRequest {
  namespace: string;
  /** The dimensions that pick the resource, for example FunctionName or QueueName. */
  dimensions: Dimension[];
  metrics: readonly MetricDefinition[];
  window: MetricWindow;
}

function toMetricPoints(result: MetricDataResult): MetricPoint[] {
  const timestamps = result.Timestamps ?? [];
  const values = result.Values ?? [];
  return timestamps
    .map((timestamp, index) => ({ timestamp: timestamp.toISOString(), value: values[index] }))
    .filter((point): point is MetricPoint => point.value !== undefined);
}

/**
 * The metrics of one resource for a service's monitoring tab, one series per definition in the
 * order given, read with a single GetMetricData over every page.
 */
export async function getResourceMetrics(
  client: CloudWatchClient,
  request: ResourceMetricsRequest,
): Promise<MetricSeries[]> {
  const queries = request.metrics.map((metric) => ({
    Id: metric.id,
    MetricStat: {
      Metric: {
        Namespace: request.namespace,
        MetricName: metric.metricName,
        Dimensions: request.dimensions,
      },
      Period: request.window.period,
      Stat: metric.stat,
    },
  }));
  const pointsById = new Map<string, MetricPoint[]>();
  const seenTokens = new Set<string>();
  let nextToken: string | undefined;
  do {
    const response = await client.send(
      new GetMetricDataCommand({
        StartTime: request.window.startTime,
        EndTime: request.window.endTime,
        ScanBy: 'TimestampAscending',
        MetricDataQueries: queries,
        NextToken: nextToken,
      }),
    );
    for (const result of response.MetricDataResults ?? []) {
      const id = result.Id ?? '';
      pointsById.set(id, [...(pointsById.get(id) ?? []), ...toMetricPoints(result)]);
    }
    nextToken = response.NextToken;
    // A token that comes back again would page forever
    if (nextToken && seenTokens.has(nextToken)) break;
    if (nextToken) seenTokens.add(nextToken);
  } while (nextToken);

  return request.metrics.map((metric) => ({
    id: metric.id,
    label: metric.label,
    // Each page is ascending on its own; sorting the merged list keeps the whole series ascending
    points: (pointsById.get(metric.id) ?? []).sort((left, right) =>
      left.timestamp.localeCompare(right.timestamp),
    ),
  }));
}
