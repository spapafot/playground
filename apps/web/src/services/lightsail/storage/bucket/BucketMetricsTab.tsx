import Box from '@cloudscape-design/components/box';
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
import { formatBytes } from '../storage-format';
import { useBucketMetrics } from '../storage-queries';

const DEFAULT_RANGE: MetricTimeRangeId = '1d';

interface GraphDefinition {
  seriesId: string;
  title: string;
  description: string;
  unit: string;
  valueFormatter?: (value: number) => string;
}

const GRAPHS: readonly GraphDefinition[] = [
  {
    seriesId: 'bucketSize',
    title: 'Bucket size',
    description: 'The total size of the objects stored in the bucket.',
    unit: 'Bytes',
    valueFormatter: formatBytes,
  },
  {
    seriesId: 'numberOfObjects',
    title: 'Number of objects',
    description: 'The number of objects in the bucket, folders included.',
    unit: 'Count',
  },
];

/** Metrics (built without a capture): the bucket's size and object count over a time range. */
export function BucketMetricsTab({ bucketName }: { bucketName: string }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useBucketMetrics(bucketName, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The emulator reports the bucket's current values at each read."
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button
                iconName="refresh"
                ariaLabel="Refresh metrics"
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
        <ColumnLayout columns={2}>
          {GRAPHS.map((graph) => (
            <section key={graph.seriesId} aria-label={graph.title}>
              <SpaceBetween size="xs">
                <Header variant="h3" description={graph.description}>
                  {graph.title}
                </Header>
                <MetricChart
                  series={(data?.metrics ?? []).filter((series) => series.id === graph.seriesId)}
                  startTime={timeWindow.startTime}
                  endTime={timeWindow.endTime}
                  status={isPending ? 'loading' : 'finished'}
                  ariaLabel={`${graph.title} graph`}
                  unit={graph.unit}
                  valueFormatter={graph.valueFormatter}
                  hideLegend
                />
              </SpaceBetween>
            </section>
          ))}
        </ColumnLayout>
      )}
      <Box variant="small" color="text-body-secondary" margin={{ top: 's' }}>
        Times are in UTC.
      </Box>
    </Container>
  );
}
