import { useState } from 'react';

import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import {
  DEFAULT_METRIC_RANGE,
  MetricsContainer,
  type MetricWidget,
} from '../components/MetricsContainer';
import { REQUEST_WIDGETS, HOST_WIDGETS } from '../load-balancers/load-balancer-metric-widgets';
import { isHttpTargetGroup } from './target-group-format';
import type { TargetGroupSummary } from './target-group-types';
import { useTargetGroupMetrics } from './target-groups-queries';

const TARGET_GROUP_WIDGETS: readonly MetricWidget[] = [...HOST_WIDGETS, ...REQUEST_WIDGETS];

/** The emulator publishes no metrics for the target groups of Gateway Load Balancers. */
export function hasTargetGroupMetrics(targetGroup: TargetGroupSummary): boolean {
  return targetGroup.protocol !== 'GENEVE';
}

export function TargetGroupMonitoringTab({ targetGroup }: { targetGroup: TargetGroupSummary }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_METRIC_RANGE);
  const metrics = useTargetGroupMetrics(targetGroup.name, range);
  const isRequestBased = isHttpTargetGroup(targetGroup) || targetGroup.targetType === 'lambda';
  return (
    <MetricsContainer
      title="CloudWatch metrics"
      description="CloudWatch has data while a load balancer sends traffic to this target group."
      widgets={isRequestBased ? TARGET_GROUP_WIDGETS : HOST_WIDGETS}
      range={range}
      onRangeChange={setRange}
      query={metrics}
    />
  );
}
