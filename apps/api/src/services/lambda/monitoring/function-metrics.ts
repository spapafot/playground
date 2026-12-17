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
] as const;

/**
 * The function's runtime metrics for the Monitor tab. Uses only the FunctionName dimension, the
 * aggregate over all versions that the console shows under "Filter metrics by: Function".
 */
export async function getFunctionMetrics(
  client: CloudWatchClient,
  functionName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(client, {
    namespace: LAMBDA_NAMESPACE,
    dimensions: [{ Name: 'FunctionName', Value: functionName }],
    metrics: FUNCTION_METRICS,
    window,
  });
}
