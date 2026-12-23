import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart, type MetricSeries } from '../../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useVolumeMetrics } from '../instances-queries';
import type { VolumeMetrics } from '../instances-types';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const GRAPHS_PER_ROW = 2;

/** The console's graphs that the emulator has data for, keyed by the API's series ids. */
const GRAPHS = [
  { id: 'readThroughput', title: 'Read throughput (KiB/s)', unit: 'KiB/s' },
  { id: 'writeThroughput', title: 'Write throughput (KiB/s)', unit: 'KiB/s' },
  { id: 'readOperations', title: 'Read operations (Ops/s)', unit: 'Ops/s' },
  { id: 'writeOperations', title: 'Write operations (Ops/s)', unit: 'Ops/s' },
] as const;

/** One line per volume. */
function seriesOf(graphId: string, volumes: readonly VolumeMetrics[]): MetricSeries[] {
  return volumes.map(({ volumeId, metrics }) => ({
    id: volumeId,
    label: volumeId,
    points: metrics.find((series) => series.id === graphId)?.points ?? [],
  }));
}

/** The CloudWatch graphs of the volumes, in the instance's Storage tab. */
export function VolumeMonitoring({ instanceId }: { instanceId: string }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useVolumeMetrics(instanceId, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  return (
    <SpaceBetween size="m">
      <Box float="right">
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <MetricTimeRangeControl value={range} onChange={setRange} />
          <Button
            iconName="refresh"
            ariaLabel="Refresh volume metrics"
            loading={isFetching && !isPending}
            onClick={() => void refetch()}
          />
        </SpaceBetween>
      </Box>
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="volume metrics"
          onRetry={() => void refetch()}
        />
      ) : (
        <ColumnLayout columns={GRAPHS_PER_ROW}>
          {GRAPHS.map((graph) => (
            <section key={graph.id} aria-label={graph.title}>
              <Header variant="h3">{graph.title}</Header>
              <MetricChart
                series={seriesOf(graph.id, data?.volumes ?? [])}
                startTime={timeWindow.startTime}
                endTime={timeWindow.endTime}
                status={isPending ? 'loading' : 'finished'}
                ariaLabel={`${graph.title} graph`}
                unit={graph.unit}
              />
            </section>
          ))}
        </ColumnLayout>
      )}
    </SpaceBetween>
  );
}
