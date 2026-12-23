import Button from '@cloudscape-design/components/button';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import {
  DEFAULT_METRIC_RANGE,
  MetricsContainer,
  type MetricWidget,
} from '../components/MetricsContainer';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMetrics } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';
import { useGroupChange } from './use-group-change';

/** The console's titles of the group metrics, keyed by the series ids of the API. */
const WIDGETS: readonly MetricWidget[] = [
  { id: 'groupMinSize', title: 'Minimum group size (count)', unit: 'Count' },
  { id: 'groupMaxSize', title: 'Maximum group size (count)', unit: 'Count' },
  { id: 'groupDesiredCapacity', title: 'Desired capacity (count)', unit: 'Count' },
  { id: 'groupInServiceInstances', title: 'In service instances (count)', unit: 'Count' },
  { id: 'groupPendingInstances', title: 'Pending instances (count)', unit: 'Count' },
  { id: 'groupStandbyInstances', title: 'Standby instances (count)', unit: 'Count' },
  { id: 'groupTerminatingInstances', title: 'Terminating instances (count)', unit: 'Count' },
  { id: 'groupTotalInstances', title: 'Total instances (count)', unit: 'Count' },
];

/** The Auto Scaling metrics of the group; CloudWatch has them only while collection is on. */
export function GroupMonitoringTab({ group }: { group: AutoScalingGroupSummary }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_METRIC_RANGE);
  const metrics = useGroupMetrics(group.name, range);
  const isEnabled = group.enabledMetrics.length > 0;
  const { save, isSaving } = useGroupChange({
    change: (enabled: boolean) => autoScalingGroupsApi.setGroupMetrics(group.name, enabled),
    success: `Successfully ${isEnabled ? 'disabled' : 'enabled'} group metrics collection.`,
    failure: `Failed to ${isEnabled ? 'disable' : 'enable'} group metrics collection`,
    onDone: () => undefined,
  });
  const hasData = metrics.data?.metrics.some((metric) => metric.points.length > 0) ?? false;

  return (
    <MetricsContainer
      title="Auto Scaling group metrics"
      description={
        isEnabled
          ? 'Group metrics collection is on: CloudWatch gets the size of the group every minute.'
          : 'Group metrics collection is off.'
      }
      widgets={WIDGETS}
      range={range}
      onRangeChange={setRange}
      query={metrics}
      actions={
        <Button loading={isSaving} onClick={() => save(!isEnabled)}>
          {isEnabled ? 'Disable' : 'Enable'}
        </Button>
      }
      empty={
        isEnabled || hasData ? undefined : (
          <EmptyState
            title="No group metrics"
            description="Enable group metrics collection to see graphs of the group's size."
          />
        )
      }
    />
  );
}
