import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../shared/metric-data.js';
import type { FirehoseContext } from './firehose-common.js';

/** The metrics that the emulator writes, in the order of the console. */
const STREAM_METRICS: readonly MetricDefinition[] = [
  metric('incomingBytes', 'IncomingBytes', 'Sum'),
  metric('incomingRecords', 'IncomingRecords', 'Sum'),
  metric('deliverySuccess', 'DeliveryToS3.Success', 'Average'),
  metric('deliveryFreshness', 'DeliveryToS3.DataFreshness', 'Maximum'),
  metric('deliveryRecords', 'DeliveryToS3.Records', 'Sum'),
  metric('deliveryBytes', 'DeliveryToS3.Bytes', 'Sum'),
];

function metric(id: string, metricName: string, stat: string): MetricDefinition {
  return { id, label: metricName, metricName, stat };
}

export function getStreamMetrics(
  context: FirehoseContext,
  streamName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(context.cloudwatch(), {
    namespace: 'AWS/Firehose',
    dimensions: [{ Name: 'DeliveryStreamName', Value: streamName }],
    metrics: STREAM_METRICS,
    window,
  });
}
