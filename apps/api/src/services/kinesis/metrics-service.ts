import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../shared/metric-data.js';
import type { KinesisContext } from './kinesis-common.js';

/** The graphs of the Monitoring tab, in the order of the console. */
export const STREAM_METRICS: readonly MetricDefinition[] = [
  metric('getRecordsBytes', 'GetRecords.Bytes', 'Sum'),
  metric('getRecordsIteratorAge', 'GetRecords.IteratorAgeMilliseconds', 'Maximum'),
  metric('getRecordsRecords', 'GetRecords.Records', 'Sum'),
  metric('getRecordsSuccess', 'GetRecords.Success', 'Average'),
  metric('incomingBytes', 'IncomingBytes', 'Sum'),
  metric('incomingRecords', 'IncomingRecords', 'Sum'),
  metric('putRecordBytes', 'PutRecord.Bytes', 'Sum'),
  metric('putRecordSuccess', 'PutRecord.Success', 'Average'),
  metric('putRecordsBytes', 'PutRecords.Bytes', 'Sum'),
  metric('putRecordsSuccessful', 'PutRecords.SuccessfulRecords', 'Sum'),
  metric('putRecordsFailed', 'PutRecords.FailedRecords', 'Sum'),
  metric('putRecordsThrottled', 'PutRecords.ThrottledRecords', 'Sum'),
];

function metric(id: string, metricName: string, stat: string): MetricDefinition {
  return { id, label: metricName, metricName, stat };
}

export function getStreamMetrics(
  context: KinesisContext,
  streamName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(context.cloudwatch(), {
    namespace: 'AWS/Kinesis',
    dimensions: [{ Name: 'StreamName', Value: streamName }],
    metrics: STREAM_METRICS,
    window,
  });
}
