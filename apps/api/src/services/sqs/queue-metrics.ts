import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { getResourceMetrics, type MetricSeries, type MetricWindow } from '../shared/metric-data.js';

const SQS_NAMESPACE = 'AWS/SQS';

/**
 * The queue metrics of the console's Monitoring tab, with the statistic AWS recommends for
 * each: sums for the counters, averages for the gauges and the message size, and the maximum
 * for the age of the oldest message.
 */
const QUEUE_METRICS = [
  {
    id: 'messagesVisible',
    label: 'ApproximateNumberOfMessagesVisible',
    metricName: 'ApproximateNumberOfMessagesVisible',
    stat: 'Average',
  },
  {
    id: 'ageOfOldestMessage',
    label: 'ApproximateAgeOfOldestMessage',
    metricName: 'ApproximateAgeOfOldestMessage',
    stat: 'Maximum',
  },
  {
    id: 'messagesNotVisible',
    label: 'ApproximateNumberOfMessagesNotVisible',
    metricName: 'ApproximateNumberOfMessagesNotVisible',
    stat: 'Average',
  },
  {
    id: 'messagesDelayed',
    label: 'ApproximateNumberOfMessagesDelayed',
    metricName: 'ApproximateNumberOfMessagesDelayed',
    stat: 'Average',
  },
  {
    id: 'messagesSent',
    label: 'NumberOfMessagesSent',
    metricName: 'NumberOfMessagesSent',
    stat: 'Sum',
  },
  {
    id: 'messagesReceived',
    label: 'NumberOfMessagesReceived',
    metricName: 'NumberOfMessagesReceived',
    stat: 'Sum',
  },
  {
    id: 'messagesDeleted',
    label: 'NumberOfMessagesDeleted',
    metricName: 'NumberOfMessagesDeleted',
    stat: 'Sum',
  },
  {
    id: 'emptyReceives',
    label: 'NumberOfEmptyReceives',
    metricName: 'NumberOfEmptyReceives',
    stat: 'Sum',
  },
  {
    id: 'sentMessageSize',
    label: 'SentMessageSize',
    metricName: 'SentMessageSize',
    stat: 'Average',
  },
] as const;

/** The queue's AWS/SQS metrics by QueueName, one series per metric in widget order. */
export async function getQueueMetrics(
  client: CloudWatchClient,
  queueName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(client, {
    namespace: SQS_NAMESPACE,
    dimensions: [{ Name: 'QueueName', Value: queueName }],
    metrics: QUEUE_METRICS,
    window,
  });
}
