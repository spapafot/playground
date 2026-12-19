import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { MetricChart, type MetricThreshold } from '../../../components/MetricChart';
import { GraphTimeRangeControl } from '../time-range/GraphTimeRangeControl';
import { graphTimeWindow, type GraphTimeRange } from '../time-range/graph-time-range';
import { useMetricData, useMetricQueries } from './metrics-queries';
import type { GraphSeries, GraphedMetric, MetricDataQuery } from './metrics-types';

const UNTITLED_GRAPH = 'Untitled graph';

/** The graph's data, for a `renderChart` that draws it in another view. */
export interface GraphResult {
  series: GraphSeries[];
  startTime: Date;
  endTime: Date;
  status: 'loading' | 'error' | 'finished';
  errorText: string | undefined;
  onRetry: () => void;
}

interface MetricGraphPanelProps {
  metrics: readonly GraphedMetric[];
  /**
   * Graphs these queries instead of `metrics`: metric rows with math, SEARCH, Metrics Insights
   * and data source rows, as the Metrics page's Graphed metrics tab holds them.
   */
  queries?: readonly MetricDataQuery[];
  /** Draws the data in another view than the line chart. */
  renderChart?: (result: GraphResult) => ReactNode;
  range: GraphTimeRange;
  onRangeChange: (range: GraphTimeRange) => void;
  ariaLabel: string;
  /** Defaults to the metric name when one metric is graphed, else "Untitled graph". */
  title?: string;
  /** h3 where the graph sits inside another container, as the alarm preview does. */
  headerVariant?: 'h2' | 'h3';
  description?: ReactNode;
  thresholds?: readonly MetricThreshold[];
  height?: number;
}

/** The graph above the console's metric tabs: title, time range, UTC note, refresh, chart. */
export function MetricGraphPanel({
  metrics,
  range,
  onRangeChange,
  ariaLabel,
  title,
  headerVariant = 'h2',
  description,
  thresholds,
  height,
  queries,
  renderChart,
}: MetricGraphPanelProps) {
  // Only one of the two runs: the other is disabled by its empty list
  const metricsData = useMetricData(range, queries ? [] : metrics);
  const queriesData = useMetricQueries(range, queries ?? []);
  const metricData = queries ? queriesData : metricsData;
  const isEmpty = queries
    ? !queries.some((query) => query.returnData ?? true)
    : metrics.length === 0;
  const fallbackWindow = graphTimeWindow(range);
  const graphTitle = title ?? (metrics.length === 1 ? metrics[0]?.metricName : UNTITLED_GRAPH);
  const result: GraphResult = {
    series: metricData.data?.series ?? [],
    startTime: metricData.data?.startTime ?? fallbackWindow.startTime,
    endTime: metricData.data?.endTime ?? fallbackWindow.endTime,
    status: metricData.isError ? 'error' : metricData.isPending ? 'loading' : 'finished',
    errorText: metricData.error?.message,
    onRetry: () => void metricData.refetch(),
  };

  return (
    <Container
      header={
        <Header
          variant={headerVariant}
          description={description}
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <GraphTimeRangeControl value={range} onChange={onRangeChange} />
              <Box color="text-body-secondary">UTC timezone</Box>
              <Button
                iconName="refresh"
                ariaLabel="Refresh"
                disabled={isEmpty}
                loading={metricData.isFetching}
                onClick={() => void metricData.refetch()}
              />
            </SpaceBetween>
          }
        >
          {graphTitle}
        </Header>
      }
    >
      {isEmpty ? (
        <Box textAlign="center" color="inherit" padding={{ vertical: 'xxl' }}>
          <b>Your CloudWatch graph is empty.</b>
          <Box variant="p" color="inherit">
            Select some metrics to appear here.
          </Box>
        </Box>
      ) : renderChart ? (
        renderChart(result)
      ) : (
        <MetricChart
          series={result.series}
          startTime={result.startTime}
          endTime={result.endTime}
          status={result.status}
          errorText={result.errorText}
          onRecoveryClick={result.onRetry}
          ariaLabel={ariaLabel}
          thresholds={thresholds}
          height={height}
        />
      )}
    </Container>
  );
}
