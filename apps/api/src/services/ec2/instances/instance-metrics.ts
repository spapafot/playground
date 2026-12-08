import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';

const EC2_NAMESPACE = 'AWS/EC2';

/**
 * The AWS/EC2 metrics of the console's instance Monitoring tab that the emulator publishes,
 * in the console's order. CPU is a percentage, so it is averaged. The byte, packet and
 * operation counters are summed, so a point is what moved in its period. A status check point
 * is 1 when the check failed at any time in the period, so those take the maximum.
 */
export const INSTANCE_METRICS: readonly MetricDefinition[] = [
  { id: 'cpuUtilization', label: 'CPUUtilization', metricName: 'CPUUtilization', stat: 'Average' },
  {
    id: 'statusCheckFailed',
    label: 'StatusCheckFailed',
    metricName: 'StatusCheckFailed',
    stat: 'Maximum',
  },
  {
    id: 'statusCheckFailedInstance',
    label: 'StatusCheckFailed_Instance',
    metricName: 'StatusCheckFailed_Instance',
    stat: 'Maximum',
  },
  {
    id: 'statusCheckFailedSystem',
    label: 'StatusCheckFailed_System',
    metricName: 'StatusCheckFailed_System',
    stat: 'Maximum',
  },
  { id: 'networkIn', label: 'NetworkIn', metricName: 'NetworkIn', stat: 'Sum' },
  { id: 'networkOut', label: 'NetworkOut', metricName: 'NetworkOut', stat: 'Sum' },
  {
    id: 'networkPacketsIn',
    label: 'NetworkPacketsIn',
    metricName: 'NetworkPacketsIn',
    stat: 'Sum',
  },
  {
    id: 'networkPacketsOut',
    label: 'NetworkPacketsOut',
    metricName: 'NetworkPacketsOut',
    stat: 'Sum',
  },
  { id: 'diskReadBytes', label: 'DiskReadBytes', metricName: 'DiskReadBytes', stat: 'Sum' },
  { id: 'diskReadOps', label: 'DiskReadOps', metricName: 'DiskReadOps', stat: 'Sum' },
  { id: 'diskWriteBytes', label: 'DiskWriteBytes', metricName: 'DiskWriteBytes', stat: 'Sum' },
  { id: 'diskWriteOps', label: 'DiskWriteOps', metricName: 'DiskWriteOps', stat: 'Sum' },
  {
    id: 'metadataNoToken',
    label: 'MetadataNoToken',
    metricName: 'MetadataNoToken',
    stat: 'Sum',
  },
];

/** The instance's AWS/EC2 metrics by InstanceId, one series per metric in widget order. */
export async function getInstanceMetrics(
  client: CloudWatchClient,
  instanceId: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(client, {
    namespace: EC2_NAMESPACE,
    dimensions: [{ Name: 'InstanceId', Value: instanceId }],
    metrics: INSTANCE_METRICS,
    window,
  });
}
