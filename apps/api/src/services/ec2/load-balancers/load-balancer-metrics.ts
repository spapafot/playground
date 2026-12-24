import type { CloudWatchClient, Dimension } from '@aws-sdk/client-cloudwatch';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import { loadBalancerTypeFromArn, nameFromArn } from './load-balancing-helpers.js';

const NAMESPACES: Readonly<Record<string, string>> = {
  application: 'AWS/ApplicationELB',
  network: 'AWS/NetworkELB',
};

function sumOf(id: string, label: string, metricName: string): MetricDefinition {
  return { id, label, metricName, stat: 'Sum' };
}

/** What CloudWatch has per target group and per load balancer. */
const REQUEST_METRICS: readonly MetricDefinition[] = [
  sumOf('requests', 'Requests', 'RequestCount'),
  {
    id: 'targetResponseTime',
    label: 'Target response time',
    metricName: 'TargetResponseTime',
    stat: 'Average',
  },
  sumOf('target2xx', 'HTTP 2XX', 'HTTPCode_Target_2XX_Count'),
  sumOf('target3xx', 'HTTP 3XX', 'HTTPCode_Target_3XX_Count'),
  sumOf('target4xx', 'HTTP 4XX', 'HTTPCode_Target_4XX_Count'),
  sumOf('target5xx', 'HTTP 5XX', 'HTTPCode_Target_5XX_Count'),
  sumOf('targetConnectionErrors', 'Target connection errors', 'TargetConnectionErrorCount'),
];

/** The answers the load balancer gives by itself, without a target. */
const LOAD_BALANCER_METRICS: readonly MetricDefinition[] = [
  ...REQUEST_METRICS,
  sumOf('elb4xx', 'ELB 4XX', 'HTTPCode_ELB_4XX_Count'),
  sumOf('elb5xx', 'ELB 5XX', 'HTTPCode_ELB_5XX_Count'),
  sumOf('fixedResponses', 'Fixed responses', 'HTTP_Fixed_Response_Count'),
  sumOf('redirects', 'Redirects', 'HTTP_Redirect_Count'),
];

const HOST_METRICS = [
  { id: 'healthyHosts', metricName: 'HealthyHostCount' },
  { id: 'unhealthyHosts', metricName: 'UnHealthyHostCount' },
] as const;

/** CloudWatch names a load balancer "app/<name>/<id>", its ARN without the first segments. */
function loadBalancerDimension(arn: string): Dimension {
  return { Name: 'LoadBalancer', Value: arn.split(':loadbalancer/').at(-1) };
}

/** A target group is "targetgroup/<name>/<id>". */
function targetGroupDimension(arn: string): Dimension {
  return { Name: 'TargetGroup', Value: arn.split(':').at(-1) };
}

interface TargetGroupMetricsRequest {
  loadBalancerArn: string;
  targetGroupArn: string;
  window: MetricWindow;
}

/** Healthy and unhealthy hosts exist per target group only; the label is the group's name. */
async function getHostMetrics(
  client: CloudWatchClient,
  { loadBalancerArn, targetGroupArn, window }: TargetGroupMetricsRequest,
  idSuffix = '',
): Promise<MetricSeries[]> {
  return getResourceMetrics(client, {
    namespace: NAMESPACES[loadBalancerTypeFromArn(loadBalancerArn) ?? ''] ?? '',
    dimensions: [targetGroupDimension(targetGroupArn), loadBalancerDimension(loadBalancerArn)],
    metrics: HOST_METRICS.map(({ id, metricName }) => ({
      id: `${id}${idSuffix}`,
      label: nameFromArn(targetGroupArn),
      metricName,
      stat: 'Average',
    })),
    window,
  });
}

/**
 * The metrics of an Application or Network Load Balancer. The host counts come as one series per
 * target group, with ids "healthyHosts0", "healthyHosts1" and so on. A Network Load Balancer has
 * only those on the emulator, and a Gateway Load Balancer has none.
 */
export async function getLoadBalancerMetrics(
  client: CloudWatchClient,
  loadBalancerArn: string,
  targetGroupArns: readonly string[],
  window: MetricWindow,
): Promise<MetricSeries[]> {
  const requestMetrics =
    loadBalancerTypeFromArn(loadBalancerArn) === 'application'
      ? getResourceMetrics(client, {
          namespace: 'AWS/ApplicationELB',
          dimensions: [loadBalancerDimension(loadBalancerArn)],
          metrics: LOAD_BALANCER_METRICS,
          window,
        })
      : [];
  const hostMetrics = targetGroupArns.map((targetGroupArn, index) =>
    getHostMetrics(client, { loadBalancerArn, targetGroupArn, window }, String(index)),
  );
  return (await Promise.all([requestMetrics, ...hostMetrics])).flat();
}

/** The metrics of a target group behind one load balancer. */
export async function getTargetGroupMetrics(
  client: CloudWatchClient,
  request: TargetGroupMetricsRequest,
): Promise<MetricSeries[]> {
  const { loadBalancerArn, targetGroupArn, window } = request;
  const requestMetrics =
    loadBalancerTypeFromArn(loadBalancerArn) === 'application'
      ? getResourceMetrics(client, {
          namespace: 'AWS/ApplicationELB',
          dimensions: [
            targetGroupDimension(targetGroupArn),
            loadBalancerDimension(loadBalancerArn),
          ],
          metrics: REQUEST_METRICS,
          window,
        })
      : [];
  return (await Promise.all([requestMetrics, getHostMetrics(client, request)])).flat();
}
