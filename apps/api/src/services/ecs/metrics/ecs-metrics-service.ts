import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import type { EcsContext } from '../ecs-context.js';

const ECS_NAMESPACE = 'AWS/ECS';
const INSIGHTS_NAMESPACE = 'ECS/ContainerInsights';

/** CloudWatch gauges, one point a minute; the average keeps longer periods readable. */
function gauge(metricName: string, label = metricName): MetricDefinition {
  // GetMetricData ids start with a lower case letter
  const id = metricName.replace(/^[A-Z]+(?=[A-Z][a-z])|^[A-Z]/, (start) => start.toLowerCase());
  return { id, label, metricName, stat: 'Average' };
}

/** Published for every service, with or without Container Insights. */
const SERVICE_METRICS = [
  gauge('CPUUtilization', 'CPU utilization'),
  gauge('MemoryUtilization', 'Memory utilization'),
];

/** Published for the cluster and for each service while Container Insights is on. */
const INSIGHTS_USAGE_METRICS = [
  gauge('CpuUtilized', 'Utilized'),
  gauge('CpuReserved', 'Reserved'),
  gauge('MemoryUtilized', 'Utilized'),
  gauge('MemoryReserved', 'Reserved'),
  gauge('NetworkRxBytes', 'Received'),
  gauge('NetworkTxBytes', 'Sent'),
  gauge('StorageReadBytes', 'Read'),
  gauge('StorageWriteBytes', 'Written'),
];

const INSIGHTS_CLUSTER_METRICS = [
  ...INSIGHTS_USAGE_METRICS,
  gauge('TaskCount', 'Tasks'),
  gauge('ServiceCount', 'Services'),
];

const INSIGHTS_SERVICE_METRICS = [
  ...INSIGHTS_USAGE_METRICS,
  gauge('DesiredTaskCount', 'Desired'),
  gauge('RunningTaskCount', 'Running'),
  gauge('PendingTaskCount', 'Pending'),
];

/** The cluster's Container Insights metrics; every series is empty while it is turned off. */
export async function getClusterMetrics(
  context: EcsContext,
  clusterName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(context.cloudWatch(), {
    namespace: INSIGHTS_NAMESPACE,
    dimensions: [{ Name: 'ClusterName', Value: clusterName }],
    metrics: INSIGHTS_CLUSTER_METRICS,
    window,
  });
}

/** The service's own two metrics, then those Container Insights adds. */
export async function getServiceMetrics(
  context: EcsContext,
  clusterName: string,
  serviceName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  const dimensions = [
    { Name: 'ClusterName', Value: clusterName },
    { Name: 'ServiceName', Value: serviceName },
  ];
  const [serviceMetrics, insightsMetrics] = await Promise.all([
    getResourceMetrics(context.cloudWatch(), {
      namespace: ECS_NAMESPACE,
      dimensions,
      metrics: SERVICE_METRICS,
      window,
    }),
    getResourceMetrics(context.cloudWatch(), {
      namespace: INSIGHTS_NAMESPACE,
      dimensions,
      metrics: INSIGHTS_SERVICE_METRICS,
      window,
    }),
  ]);
  return [...serviceMetrics, ...insightsMetrics];
}
