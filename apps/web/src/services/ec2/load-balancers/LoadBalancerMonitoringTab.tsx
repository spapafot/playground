import { useState } from 'react';

import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import {
  DEFAULT_METRIC_RANGE,
  MetricsContainer,
  type MetricWidget,
} from '../components/MetricsContainer';
import {
  HOST_WIDGETS,
  OWN_RESPONSE_WIDGETS,
  REQUEST_WIDGETS,
} from './load-balancer-metric-widgets';
import type { LoadBalancerSummary } from './load-balancer-types';
import { useLoadBalancerMetrics } from './load-balancers-queries';

const APPLICATION_WIDGETS: readonly MetricWidget[] = [
  ...REQUEST_WIDGETS,
  ...OWN_RESPONSE_WIDGETS,
  ...HOST_WIDGETS,
];

/** The graphs the emulator publishes: a Network Load Balancer has its host counts only. */
export function LoadBalancerMonitoringTab({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_METRIC_RANGE);
  const metrics = useLoadBalancerMetrics(loadBalancer.name, range);
  return (
    <MetricsContainer
      title="CloudWatch metrics"
      widgets={loadBalancer.type === 'application' ? APPLICATION_WIDGETS : HOST_WIDGETS}
      range={range}
      onRangeChange={setRange}
      query={metrics}
    />
  );
}
