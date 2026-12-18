import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  getResourceMetrics,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';

export type { MetricPoint, MetricSeries, MetricWindow } from '../../shared/metric-data.js';

const LAMBDA_NAMESPACE = 'AWS/Lambda';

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
  { id: 'asyncEventAgeMinimum', label: 'Minimum', metricName: 'AsyncEventAge', stat: 'Minimum' },
  { id: 'asyncEventAgeAverage', label: 'Average', metricName: 'AsyncEventAge', stat: 'Average' },
  { id: 'asyncEventAgeMaximum', label: 'Maximum', metricName: 'AsyncEventAge', stat: 'Maximum' },
  { id: 'asyncEventsReceived', label: 'Received', metricName: 'AsyncEventsReceived', stat: 'Sum' },
  { id: 'asyncEventsDropped', label: 'Dropped', metricName: 'AsyncEventsDropped', stat: 'Sum' },
  {
    id: 'destinationDeliveryFailures',
    label: 'Destination delivery failures',
    metricName: 'DestinationDeliveryFailures',
    stat: 'Sum',
  },
  {
    id: 'deadLetterErrors',
    label: 'Dead letter queue failures',
    metricName: 'DeadLetterErrors',
    stat: 'Sum',
  },
  { id: 'iteratorAge', label: 'Maximum', metricName: 'IteratorAge', stat: 'Maximum' },
] as const;

/**
 * The function's runtime metrics for the Monitor tab. Without a resource they are the aggregate
 * over all versions and aliases ("Filter metrics by: Function"); a resource narrows them to the
 * unqualified function (its name), a version ("<name>:<version>") or an alias.
 */
export async function getFunctionMetrics(
  client: CloudWatchClient,
  functionName: string,
  window: MetricWindow,
  resource?: string,
): Promise<MetricSeries[]> {
  return getResourceMetrics(client, {
    namespace: LAMBDA_NAMESPACE,
    dimensions: [
      { Name: 'FunctionName', Value: functionName },
      ...(resource ? [{ Name: 'Resource', Value: resource }] : []),
    ],
    metrics: FUNCTION_METRICS,
    window,
  });
}
