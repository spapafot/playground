import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';

const EBS_NAMESPACE = 'AWS/EBS';
const BYTES_PER_KIB = 1024;

interface VolumeMetricDefinition extends MetricDefinition {
  /** What one unit of the graph is, in units of the metric. */
  scale: number;
}

/** The AWS/EBS metrics that the emulator publishes, as rates per second. */
const VOLUME_METRICS: readonly VolumeMetricDefinition[] = [
  { id: 'readThroughput', metricName: 'VolumeReadBytes', scale: BYTES_PER_KIB },
  { id: 'writeThroughput', metricName: 'VolumeWriteBytes', scale: BYTES_PER_KIB },
  { id: 'readOperations', metricName: 'VolumeReadOps', scale: 1 },
  { id: 'writeOperations', metricName: 'VolumeWriteOps', scale: 1 },
].map((metric) => ({ ...metric, label: metric.metricName, stat: 'Sum' }));

export interface VolumeMetrics {
  volumeId: string;
  metrics: MetricSeries[];
}

async function getVolumeMetrics(
  client: CloudWatchClient,
  volumeId: string,
  window: MetricWindow,
): Promise<VolumeMetrics> {
  const metrics = await getResourceMetrics(client, {
    namespace: EBS_NAMESPACE,
    dimensions: [{ Name: 'VolumeId', Value: volumeId }],
    metrics: VOLUME_METRICS,
    window,
  });
  return {
    volumeId,
    metrics: metrics.map((series, index) => {
      const divisor = window.period * (VOLUME_METRICS[index]?.scale ?? 1);
      return {
        ...series,
        points: series.points.map((point) => ({ ...point, value: point.value / divisor })),
      };
    }),
  };
}

/** The throughput (KiB/s) and the operations (per second) of each volume. */
export function listVolumeMetrics(
  client: CloudWatchClient,
  volumeIds: readonly string[],
  window: MetricWindow,
): Promise<VolumeMetrics[]> {
  return Promise.all(volumeIds.map((volumeId) => getVolumeMetrics(client, volumeId, window)));
}
