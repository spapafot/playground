import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';

const AUTO_SCALING_NAMESPACE = 'AWS/AutoScaling';

/** Counts at a point in time, so a point is the average of its period. */
function groupMetric(name: string): MetricDefinition {
  return {
    id: name.charAt(0).toLowerCase() + name.slice(1),
    label: name,
    metricName: name,
    stat: 'Average',
  };
}

/** The group metrics of the console's Monitoring tab, in its order. */
export const GROUP_METRICS: readonly MetricDefinition[] = [
  'GroupMinSize',
  'GroupMaxSize',
  'GroupDesiredCapacity',
  'GroupInServiceInstances',
  'GroupPendingInstances',
  'GroupStandbyInstances',
  'GroupTerminatingInstances',
  'GroupTotalInstances',
].map(groupMetric);

/** The AWS/AutoScaling metrics of one group; they have data only while collection is on. */
export async function getGroupMetrics(
  client: CloudWatchClient,
  groupName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(client, {
    namespace: AUTO_SCALING_NAMESPACE,
    dimensions: [{ Name: 'AutoScalingGroupName', Value: groupName }],
    metrics: GROUP_METRICS,
    window,
  });
}
