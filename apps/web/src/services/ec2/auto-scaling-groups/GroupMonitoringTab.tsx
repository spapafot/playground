import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { MetricChart } from '../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { autoScalingGroupsApi } from './auto-scaling-groups-api';
import { useGroupMetrics } from './auto-scaling-groups-queries';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';
import { useGroupChange } from './use-group-change';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const WIDGETS_PER_ROW = 3;

/** The console's titles of the group metrics, keyed by the series ids of the API. */
const WIDGETS = [
  { id: 'groupMinSize', title: 'Minimum group size (count)' },
  { id: 'groupMaxSize', title: 'Maximum group size (count)' },
  { id: 'groupDesiredCapacity', title: 'Desired capacity (count)' },
  { id: 'groupInServiceInstances', title: 'In service instances (count)' },
  { id: 'groupPendingInstances', title: 'Pending instances (count)' },
  { id: 'groupStandbyInstances', title: 'Standby instances (count)' },
  { id: 'groupTerminatingInstances', title: 'Terminating instances (count)' },
  { id: 'groupTotalInstances', title: 'Total instances (count)' },
] as const;

function MetricGraphs({ groupName, range }: { groupName: string; range: MetricTimeRangeId }) {
  const { data, error, isPending, refetch } = useGroupMetrics(groupName, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={() => void refetch()} />
    );
  }
  return (
    <ColumnLayout columns={WIDGETS_PER_ROW}>
      {WIDGETS.map((widget) => (
        <section key={widget.id} aria-label={widget.title}>
          <Header variant="h3">{widget.title}</Header>
          <MetricChart
            series={(data?.metrics ?? []).filter((metric) => metric.id === widget.id)}
            startTime={timeWindow.startTime}
            endTime={timeWindow.endTime}
            status={isPending ? 'loading' : 'finished'}
            ariaLabel={`${widget.title} graph`}
            unit="Count"
          />
        </section>
      ))}
    </ColumnLayout>
  );
}

/** The Auto Scaling metrics of the group; CloudWatch has them only while collection is on. */
export function GroupMonitoringTab({ group }: { group: AutoScalingGroupSummary }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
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
    <Container
      header={
        <Header
          variant="h2"
          description={
            isEnabled
              ? 'Group metrics collection is on: CloudWatch gets the size of the group every minute.'
              : 'Group metrics collection is off.'
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button
                iconName="refresh"
                ariaLabel="Refresh metrics"
                loading={metrics.isFetching && !metrics.isPending}
                onClick={() => void metrics.refetch()}
              />
              <Button loading={isSaving} onClick={() => save(!isEnabled)}>
                {isEnabled ? 'Disable' : 'Enable'}
              </Button>
            </SpaceBetween>
          }
        >
          Auto Scaling group metrics
        </Header>
      }
    >
      {isEnabled || hasData || metrics.error ? (
        <MetricGraphs groupName={group.name} range={range} />
      ) : (
        <EmptyState
          title="No group metrics"
          description="Enable group metrics collection to see graphs of the group's size."
        />
      )}
    </Container>
  );
}
