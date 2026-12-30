import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { MetricChart } from '../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useStreamMetrics } from '../firehose-queries';
import type { FirehoseStreamDetails } from '../firehose-types';
import { buildStreamMetricWidgets } from './stream-metric-widgets';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const WIDGETS_PER_ROW = 3;

export function MonitoringTab({ stream }: { stream: FirehoseStreamDetails }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useStreamMetrics(stream.name, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const widgets = buildStreamMetricWidgets(stream, data?.metrics ?? [], timeWindow.period);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Firehose stream metrics" />}
          actions={
            widgets.length > 0 && (
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <MetricTimeRangeControl value={range} onChange={setRange} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh metrics"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
              </SpaceBetween>
            )
          }
        >
          Firehose stream metrics
        </Header>
      }
    >
      {widgets.length === 0 ? (
        <Box color="text-body-secondary">
          The emulator writes no metrics for a stream with this source and destination.
        </Box>
      ) : error ? (
        <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={() => void refetch()} />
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
  );
}
