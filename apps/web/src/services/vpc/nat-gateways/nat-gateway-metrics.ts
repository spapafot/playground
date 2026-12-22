import type { MetricTimeWindow } from '../../../components/metric-time-range';

export const NAT_GATEWAY_NAMESPACE = 'AWS/NATGateway';
const NAT_GATEWAY_DIMENSION = 'NatGatewayId';

export interface NatGatewayMetric {
  name: string;
  title: string;
  /** The statistic AWS recommends for the metric. */
  stat: 'Sum' | 'Maximum';
  unit: 'Bytes' | 'Count';
}

/** The metrics Amazon VPC publishes for a NAT gateway, in the order of the tab's graphs. */
export const NAT_GATEWAY_METRICS: readonly NatGatewayMetric[] = [
  {
    name: 'ActiveConnectionCount',
    title: 'Active connection count',
    stat: 'Maximum',
    unit: 'Count',
  },
  {
    name: 'ConnectionAttemptCount',
    title: 'Connection attempt count',
    stat: 'Sum',
    unit: 'Count',
  },
  {
    name: 'ConnectionEstablishedCount',
    title: 'Connection established count',
    stat: 'Sum',
    unit: 'Count',
  },
  { name: 'BytesInFromSource', title: 'Bytes in from source', stat: 'Sum', unit: 'Bytes' },
  {
    name: 'BytesInFromDestination',
    title: 'Bytes in from destination',
    stat: 'Sum',
    unit: 'Bytes',
  },
  { name: 'BytesOutToSource', title: 'Bytes out to source', stat: 'Sum', unit: 'Bytes' },
  { name: 'BytesOutToDestination', title: 'Bytes out to destination', stat: 'Sum', unit: 'Bytes' },
  { name: 'PacketsInFromSource', title: 'Packets in from source', stat: 'Sum', unit: 'Count' },
  {
    name: 'PacketsInFromDestination',
    title: 'Packets in from destination',
    stat: 'Sum',
    unit: 'Count',
  },
  { name: 'PacketsOutToSource', title: 'Packets out to source', stat: 'Sum', unit: 'Count' },
  {
    name: 'PacketsOutToDestination',
    title: 'Packets out to destination',
    stat: 'Sum',
    unit: 'Count',
  },
  { name: 'PacketsDropCount', title: 'Packets dropped count', stat: 'Sum', unit: 'Count' },
  { name: 'ErrorPortAllocation', title: 'Error port allocation', stat: 'Sum', unit: 'Count' },
  { name: 'IdleTimeoutCount', title: 'Idle timeout count', stat: 'Sum', unit: 'Count' },
];

/** The body of one metric data call that reads every graph of the tab. */
export function toMetricDataRequest(natGatewayId: string, window: MetricTimeWindow) {
  return {
    startTime: window.startTime.toISOString(),
    endTime: window.endTime.toISOString(),
    queries: NAT_GATEWAY_METRICS.map((metric, index) => ({
      id: `m${index}`,
      namespace: NAT_GATEWAY_NAMESPACE,
      metricName: metric.name,
      dimensions: [{ name: NAT_GATEWAY_DIMENSION, value: natGatewayId }],
      stat: metric.stat,
      period: window.period,
      label: metric.name,
    })),
  };
}
