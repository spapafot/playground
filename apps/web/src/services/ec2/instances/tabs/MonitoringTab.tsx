import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart } from '../../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DetailedMonitoringModal } from '../actions/SettingModals';
import { AddToDashboardModal } from '../alarms/AddToDashboardModal';
import { useInstanceMetrics } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';
import { buildInstanceMetricWidgets, instanceDashboardGraphs } from './instance-metric-widgets';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const WIDGETS_PER_ROW = 3;
const DETAILED_MONITORING_STATES = new Set(['enabled', 'pending']);

function monitoringDescription(monitoring: string | null): string {
  return DETAILED_MONITORING_STATES.has(monitoring ?? '')
    ? 'Detailed monitoring is enabled: Amazon EC2 sends the instance metrics to Amazon CloudWatch every minute.'
    : 'Basic monitoring: Amazon EC2 sends the instance metrics to Amazon CloudWatch every 5 minutes.';
}

/** The instance's CloudWatch graphs, as the console's Monitoring tab shows them. */
export function MonitoringTab({ instance }: { instance: InstanceDetail }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const [isManaging, setIsManaging] = useState(false);
  const [isAddingToDashboard, setIsAddingToDashboard] = useState(false);
  const { data, error, isPending, isFetching, refetch } = useInstanceMetrics(
    instance.instanceId,
    range,
  );
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const widgets = buildInstanceMetricWidgets(data?.metrics ?? []);

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description={monitoringDescription(instance.monitoring)}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <MetricTimeRangeControl value={range} onChange={setRange} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh metrics"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button onClick={() => setIsAddingToDashboard(true)}>Add to dashboard</Button>
                <Button
                  disabled={instance.state === 'terminated'}
                  onClick={() => setIsManaging(true)}
                >
                  Manage detailed monitoring
                </Button>
              </SpaceBetween>
            }
          >
            Monitoring
          </Header>
        }
      >
        {error ? (
          <ResourceErrorAlert
            error={error}
            resourceLabel="metrics"
            onRetry={() => void refetch()}
          />
        ) : (
          <ColumnLayout columns={WIDGETS_PER_ROW}>
            {widgets.map((widget) => (
              <section key={widget.id} aria-label={widget.title}>
                <Header variant="h3">{widget.title}</Header>
                <MetricChart
                  series={widget.series}
                  startTime={timeWindow.startTime}
                  endTime={timeWindow.endTime}
                  status={isPending ? 'loading' : 'finished'}
                  ariaLabel={`${widget.title} graph`}
                  unit={widget.unit}
                />
              </section>
            ))}
          </ColumnLayout>
        )}
      </Container>
      {isAddingToDashboard && (
        <AddToDashboardModal
          graphs={instanceDashboardGraphs(instance.instanceId)}
          onDismiss={() => setIsAddingToDashboard(false)}
        />
      )}
      {isManaging && (
        <DetailedMonitoringModal instance={instance} onDismiss={() => setIsManaging(false)} />
      )}
    </>
  );
}
