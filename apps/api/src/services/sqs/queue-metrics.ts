import {
  type CloudWatchClient,
  GetMetricDataCommand,
  type MetricDataResult,
} from '@aws-sdk/client-cloudwatch';
import type { MetricPoint, MetricSeries } from '../cloudwatch/metrics/metrics-service.js';

const SQS_NAMESPACE = 'AWS/SQS';

export interface QueueMetricWindow {
  startTime: Date;
  endTime: Date;
  /** Seconds GetMetricData aggregates by. */
  period: number;
}

/**
 * The queue metrics of the console's Monitoring tab, with the statistic AWS recommends for
 * each: sums for the counters, averages for the gauges and the message size, and the maximum
 * for the age of the oldest message.
 */
const QUEUE_METRICS = [
  { id: 'messagesVisible', metricName: 'ApproximateNumberOfMessagesVisible', stat: 'Average' },
  { id: 'ageOfOldestMessage', metricName: 'ApproximateAgeOfOldestMessage', stat: 'Maximum' },
  {
    id: 'messagesNotVisible',
    metricName: 'ApproximateNumberOfMessagesNotVisible',
    stat: 'Average',
  },
  { id: 'messagesDelayed', metricName: 'ApproximateNumberOfMessagesDelayed', stat: 'Average' },
  { id: 'messagesSent', metricName: 'NumberOfMessagesSent', stat: 'Sum' },
  { id: 'messagesReceived', metricName: 'NumberOfMessagesReceived', stat: 'Sum' },
  { id: 'messagesDeleted', metricName: 'NumberOfMessagesDeleted', stat: 'Sum' },
  { id: 'emptyReceives', metricName: 'NumberOfEmptyReceives', stat: 'Sum' },
  { id: 'sentMessageSize', metricName: 'SentMessageSize', stat: 'Average' },
] as const;

function toMetricPoints(result: MetricDataResult): MetricPoint[] {
  const timestamps = result.Timestamps ?? [];
  const values = result.Values ?? [];
  return timestamps
    .map((timestamp, index) => ({ timestamp: timestamp.toISOString(), value: values[index] }))
    .filter((point): point is MetricPoint => point.value !== undefined);
}

/** The queue's AWS/SQS metrics by QueueName, one series per metric in widget order. */
export async function getQueueMetrics(
  client: CloudWatchClient,
  queueName: string,
  window: QueueMetricWindow,
): Promise<MetricSeries[]> {
  const queries = QUEUE_METRICS.map((metric) => ({
    Id: metric.id,
    MetricStat: {
      Metric: {
        Namespace: SQS_NAMESPACE,
        MetricName: metric.metricName,
        Dimensions: [{ Name: 'QueueName', Value: queueName }],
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

  return QUEUE_METRICS.map((metric) => ({
    id: metric.id,
    label: metric.metricName,
    points: (pointsById.get(metric.id) ?? []).sort((left, right) =>
      left.timestamp.localeCompare(right.timestamp),
    ),
  }));
}
