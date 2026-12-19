import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart, type MetricSeries } from '../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useStageMetrics } from './http-metrics-queries';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const CHART_COLUMNS = 2;

/** One graph per metric, titled as the console's API Gateway dashboard. */
const CHARTS = [
  { id: 'count', title: 'Count (sum)', unit: 'Count' },
  { id: 'errors4xx', title: '4xx (sum)', unit: 'Count' },
  { id: 'errors5xx', title: '5xx (sum)', unit: 'Count' },
  { id: 'latency', title: 'Latency (average)', unit: 'Milliseconds' },
  { id: 'dataProcessed', title: 'Data processed (sum)', unit: 'Bytes' },
] as const;

function seriesOf(metrics: readonly MetricSeries[], id: string): MetricSeries[] {
  return metrics.filter((series) => series.id === id);
}

/** Built without a capture: the stage's AWS/ApiGateway graphs under the metrics settings. */
export function StageMetricsCharts({ apiId, stageName }: { apiId: string; stageName: string }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useStageMetrics(apiId, stageName, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Calls that reach a route of the stage. Times are in UTC."
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button
                iconName="refresh"
                ariaLabel="Refresh stage metrics"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            </SpaceBetween>
          }
        >
          Stage metrics
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="stage metrics"
          onRetry={() => void refetch()}
        />
      ) : (
        <ColumnLayout columns={CHART_COLUMNS}>
          {CHARTS.map((chart) => (
            <section key={chart.id} aria-label={chart.title}>
              <Header variant="h3">{chart.title}</Header>
              <MetricChart
                series={seriesOf(data?.metrics ?? [], chart.id)}
                startTime={timeWindow.startTime}
                endTime={timeWindow.endTime}
                status={isPending ? 'loading' : 'finished'}
                ariaLabel={`${chart.title} graph`}
                unit={chart.unit}
              />
            </section>
          ))}
        </ColumnLayout>
      )}
    </Container>
  );
}
