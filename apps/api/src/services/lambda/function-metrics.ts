import {
  type CloudWatchClient,
  GetMetricDataCommand,
  type MetricDataResult,
} from '@aws-sdk/client-cloudwatch';

const LAMBDA_NAMESPACE = 'AWS/Lambda';

/** One datapoint of a metric, timestamp as ISO text. */
export interface MetricPoint {
  timestamp: string;
  value: number;
}

/** A graphed metric, the shape every metric route of the API answers with. Points ascend. */
export interface MetricSeries {
  id: string;
  label: string;
  points: MetricPoint[];
}

export interface MetricWindow {
  startTime: Date;
  endTime: Date;
  /** Seconds GetMetricData aggregates by. */
  period: number;
}

/** The metrics of the console's Monitor tab widgets, in widget order. */
const FUNCTION_METRICS = [
  { id: 'invocations', label: 'Invocations', metricName: 'Invocations', stat: 'Sum' },
  { id: 'durationMinimum', label: 'Minimum', metricName: 'Duration', stat: 'Minimum' },
  { id: 'durationAverage', label: 'Average', metricName: 'Duration', stat: 'Average' },
  { id: 'durationMaximum', label: 'Maximum', metricName: 'Duration', stat: 'Maximum' },
  { id: 'errors', label: 'Errors', metricName: 'Errors', stat: 'Sum' },
  { id: 'throttles', label: 'Throttles', metricName: 'Throttles', stat: 'Sum' },
  {
    id: 'concurrentExecutions',
    label: 'Concurrent executions',
    metricName: 'ConcurrentExecutions',
    stat: 'Maximum',
  },
] as const;

function toMetricPoints(result: MetricDataResult | undefined): MetricPoint[] {
  const timestamps = result?.Timestamps ?? [];
  const values = result?.Values ?? [];
  return timestamps
    .map((timestamp, index) => ({ timestamp: timestamp.toISOString(), value: values[index] }))
    .filter((point): point is MetricPoint => point.value !== undefined)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}

/**
 * The function's runtime metrics for the Monitor tab. Uses only the FunctionName dimension, the
 * aggregate over all versions that the console shows under "Filter metrics by: Function".
 */
export async function getFunctionMetrics(
  client: CloudWatchClient,
  functionName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  const queries = FUNCTION_METRICS.map((metric) => ({
    Id: metric.id,
    MetricStat: {
      Metric: {
        Namespace: LAMBDA_NAMESPACE,
        MetricName: metric.metricName,
        Dimensions: [{ Name: 'FunctionName', Value: functionName }],
      },
      Period: window.period,
      Stat: metric.stat,
    },
  }));
  const pointsById = new Map<string, MetricPoint[]>();
  const seenTokens = new Set<string>();
  let nextToken: string | undefined;
  do {
    const response = await client.send(
      new GetMetricDataCommand({
        StartTime: window.startTime,
        EndTime: window.endTime,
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

  return FUNCTION_METRICS.map((metric) => ({
    id: metric.id,
    label: metric.label,
    // Each page is ascending on its own; sorting the merged list keeps the whole series ascending
    points: (pointsById.get(metric.id) ?? []).sort((left, right) =>
      left.timestamp.localeCompare(right.timestamp),
    ),
  }));
}
