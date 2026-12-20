import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useMemo } from 'react';

import { MetricChart, type MetricSeries } from '../../../../components/MetricChart';
import { isWaitingForOwnSeries, seriesOfGraph } from '../../metrics/explorer/explorer-model';
import { useMetricQueries, useMetrics } from '../../metrics/metrics-queries';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
import { BarView, formatMetricValue, PieView, StackedAreaView } from '../widgets/metric-views';
import {
  planExplorerWidget,
  type ExplorerView,
  type ExplorerWidgetSettings,
} from './explorer-widget';

/** A graph's title above its chart. */
const GRAPH_TITLE_PX = 28;
const MIN_GRAPH_HEIGHT_PX = 80;

interface ExplorerGraphViewProps {
  view: ExplorerView;
  series: MetricSeries[];
  startTime: Date;
  endTime: Date;
  status: 'loading' | 'error' | 'finished';
  ariaLabel: string;
  height: number;
}

function ExplorerGraphView({
  view,
  series,
  startTime,
  endTime,
  status,
  ariaLabel,
  height,
}: ExplorerGraphViewProps) {
  if (view === 'line' || status !== 'finished') {
    return (
      <MetricChart
        series={series}
        startTime={startTime}
        endTime={endTime}
        status={status}
        ariaLabel={ariaLabel}
        valueFormatter={(value) => formatMetricValue(value)}
        height={height}
      />
    );
  }
  if (view === 'stacked') {
    return (
      <StackedAreaView
        series={series}
        startTime={startTime}
        endTime={endTime}
        thresholds={[]}
        ariaLabel={ariaLabel}
        height={height}
      />
    );
  }
  return view === 'bar' ? (
    <BarView series={series} ariaLabel={ariaLabel} height={height} />
  ) : (
    <PieView series={series} ariaLabel={ariaLabel} height={height} />
  );
}

interface ExplorerWidgetBodyProps {
  settings: ExplorerWidgetSettings;
  range: GraphTimeRange;
  /** Pixels for the graphs, from the widget's height. */
  height: number;
}

/** An explorer widget's graphs, drawn with Metrics Insights queries as the Explorer page does. */
export function ExplorerWidgetBody({ settings, range, height }: ExplorerWidgetBodyProps) {
  const metrics = useMetrics();
  const plan = useMemo(
    () => planExplorerWidget(settings, metrics.data ?? []),
    [settings, metrics.data],
  );
  const queries = useMemo(
    () => (plan.ok ? plan.graphs.flatMap((graph) => graph.parts.map((part) => part.query)) : []),
    [plan],
  );
  const result = useMetricQueries(range, queries);

  if (!plan.ok) {
    return <Box color="text-body-secondary">{plan.message}</Box>;
  }
  if (metrics.isPending && settings.splitBy !== '') {
    return <StatusIndicator type="loading">Loading metrics</StatusIndicator>;
  }
  if (plan.graphs.length === 0) {
    return <Box color="text-body-secondary">No metrics have a value for {settings.splitBy}.</Box>;
  }
  if (result.isError) {
    return (
      <Alert
        type="error"
        header="The metric data could not be loaded."
        action={<Button onClick={() => void result.refetch()}>Retry</Button>}
      >
        {result.error.message}
      </Alert>
    );
  }
  const fallback = graphTimeWindow(range);
  const columns = Math.min(settings.graphsPerRow, plan.graphs.length);
  const rows = Math.ceil(plan.graphs.length / columns);
  const graphHeight = Math.max(MIN_GRAPH_HEIGHT_PX, Math.floor(height / rows) - GRAPH_TITLE_PX);

  return (
    <SpaceBetween size="xs">
      {plan.notes.map((note) => (
        <Box key={note} variant="small" color="text-body-secondary">
          {note}
        </Box>
      ))}
      <div
        className="lc-cw-explorer-graphs"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {plan.graphs.map((graph) => {
          const ownSeries = graph.parts.flatMap((part) =>
            seriesOfGraph(part, result.data?.series ?? []),
          );
          const isLoading = result.isPending || isWaitingForOwnSeries(result, ownSeries);
          return (
            <div key={graph.key}>
              <Box variant="h4">{graph.title}</Box>
              <ExplorerGraphView
                view={settings.view}
                series={ownSeries}
                startTime={result.data?.startTime ?? fallback.startTime}
                endTime={result.data?.endTime ?? fallback.endTime}
                status={isLoading ? 'loading' : 'finished'}
                ariaLabel={graph.title}
                height={graphHeight}
              />
            </div>
          );
        })}
      </div>
    </SpaceBetween>
  );
}
