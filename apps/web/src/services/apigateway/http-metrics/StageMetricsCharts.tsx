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
import {
  httpStageMetricsSource,
  type StageMetricsSource,
  useStageMetrics,
} from './http-metrics-queries';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const CHART_COLUMNS = 2;

export interface StageMetricChart {
  /** The series ID the API answers with. */
  id: string;
  title: string;
  unit: string;
}

/** One graph per metric, titled as the console's API Gateway dashboard. */
const HTTP_CHARTS: readonly StageMetricChart[] = [
  { id: 'count', title: 'Count (sum)', unit: 'Count' },
  { id: 'errors4xx', title: '4xx (sum)', unit: 'Count' },
  { id: 'errors5xx', title: '5xx (sum)', unit: 'Count' },
  { id: 'latency', title: 'Latency (average)', unit: 'Milliseconds' },
  { id: 'dataProcessed', title: 'Data processed (sum)', unit: 'Bytes' },
];

function seriesOf(metrics: readonly MetricSeries[], id: string): MetricSeries[] {
  return metrics.filter((series) => series.id === id);
}

interface ApiStageMetricsChartsProps {
  source: StageMetricsSource;
  charts: readonly StageMetricChart[];
  description: string;
}

/** Built without a capture: a stage's AWS/ApiGateway graphs, for any kind of API. */
export function ApiStageMetricsCharts({ source, charts, description }: ApiStageMetricsChartsProps) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useStageMetrics(source, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={description}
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
          {charts.map((chart) => (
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

/** The HTTP API stage graphs under the metrics settings. */
export function StageMetricsCharts({ apiId, stageName }: { apiId: string; stageName: string }) {
  return (
    <ApiStageMetricsCharts
      source={httpStageMetricsSource(apiId, stageName)}
      charts={HTTP_CHARTS}
      description="Calls that reach a route of the stage. Times are in UTC."
    />
  );
}
