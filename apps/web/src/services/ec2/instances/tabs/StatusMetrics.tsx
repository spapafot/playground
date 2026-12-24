import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart } from '../../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useInstanceMetrics } from '../instances-queries';
import type { InstanceDetail } from '../instances-types';

/** The captured graphs, by the series ids the API answers with. */
const STATUS_GRAPHS = [
  { id: 'statusCheckFailedSystem', title: 'Status check failed for system' },
  { id: 'statusCheckFailedInstance', title: 'Status check failed for instance' },
] as const;

/** The Metrics section of the Status and alarms tab: the graphs of the two status checks. */
export function StatusMetrics({ instance }: { instance: InstanceDetail }) {
  const [range, setRange] = useState<MetricTimeRangeId>('1h');
  const { data, error, isPending, isFetching, refetch } = useInstanceMetrics(
    instance.instanceId,
    range,
  );
  const timeWindow = data?.window ?? metricTimeWindow(range);
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button
                iconName="refresh"
                ariaLabel="Refresh status check metrics"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            </SpaceBetween>
          }
        >
          Metrics
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={() => void refetch()} />
      ) : (
        <ColumnLayout columns={STATUS_GRAPHS.length}>
          {STATUS_GRAPHS.map((graph) => (
            <section key={graph.id} aria-label={graph.title}>
              <Header variant="h3">{graph.title}</Header>
              <MetricChart
                series={(data?.metrics ?? []).filter((metric) => metric.id === graph.id)}
                startTime={timeWindow.startTime}
                endTime={timeWindow.endTime}
                status={isPending ? 'loading' : 'finished'}
                ariaLabel={`${graph.title} graph`}
                unit="Count"
              />
            </section>
          ))}
        </ColumnLayout>
      )}
    </Container>
  );
}
