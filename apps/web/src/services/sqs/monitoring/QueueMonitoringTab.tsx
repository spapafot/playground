import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useQueueMetrics } from '../queue-integrations-queries';
import { buildQueueMetricWidgets } from './queue-metric-widgets';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const WIDGETS_PER_ROW = 3;

/** The queue's CloudWatch graphs, as the console's Monitoring tab shows them. */
export function QueueMonitoringTab({ queueName }: { queueName: string }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useQueueMetrics(queueName, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const widgets = buildQueueMetricWidgets(data?.metrics ?? []);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Amazon SQS sends metrics for this queue to Amazon CloudWatch."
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
          Monitoring
        </Header>
      }
    >
      {error ? (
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
