import { type ReactNode, useState } from 'react';

import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import {
  DEFAULT_METRIC_RANGE,
  MetricsContainer,
  type MetricWidget,
} from '../../ec2/components/MetricsContainer';
import { useHealthCheckMetrics } from '../health-checks-queries';

/** The emulator publishes this metric only: no latency and no percentage of healthy checkers. */
const WIDGETS: readonly MetricWidget[] = [
  {
    id: 'status',
    title: 'Health check status',
    unit: '1 = healthy, 0 = unhealthy',
    yDomain: [0, 1],
  },
];

interface HealthCheckMetricsProps {
  healthCheckId: string;
  title: string;
  actions?: ReactNode;
}

export function HealthCheckMetrics({ healthCheckId, title, actions }: HealthCheckMetricsProps) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_METRIC_RANGE);
  const query = useHealthCheckMetrics(healthCheckId, range);
  return (
    <MetricsContainer
      title={title}
      widgets={WIDGETS}
      range={range}
      onRangeChange={setRange}
      query={query}
      actions={actions}
    />
  );
}
