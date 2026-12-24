import type { MetricWidget } from '../components/MetricsContainer';

/** The healthy and unhealthy hosts, one series per target group. */
export const HOST_WIDGETS: readonly MetricWidget[] = [
  { id: 'healthyHosts', title: 'Healthy hosts', unit: 'Count' },
  { id: 'unhealthyHosts', title: 'Unhealthy hosts', unit: 'Count' },
];

export const REQUEST_WIDGETS: readonly MetricWidget[] = [
  { id: 'requests', title: 'Requests', unit: 'Count' },
  { id: 'targetResponseTime', title: 'Target response time', unit: 'Seconds' },
  { id: 'target2xx', title: 'HTTP 2XXs', unit: 'Count' },
  { id: 'target3xx', title: 'HTTP 3XXs', unit: 'Count' },
  { id: 'target4xx', title: 'HTTP 4XXs', unit: 'Count' },
  { id: 'target5xx', title: 'HTTP 5XXs', unit: 'Count' },
  { id: 'targetConnectionErrors', title: 'Target connection errors', unit: 'Count' },
];

/** What an Application Load Balancer answers without a target. */
export const OWN_RESPONSE_WIDGETS: readonly MetricWidget[] = [
  { id: 'elb4xx', title: 'ELB HTTP 4XXs', unit: 'Count' },
  { id: 'elb5xx', title: 'ELB HTTP 5XXs', unit: 'Count' },
  { id: 'fixedResponses', title: 'HTTP fixed responses', unit: 'Count' },
  { id: 'redirects', title: 'HTTP redirects', unit: 'Count' },
];
