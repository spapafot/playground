import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { MetricChart } from '../../../../components/MetricChart';
import { useMetricQueries } from '../../metrics/metrics-queries';
import { graphTimeWindow, type GraphTimeRange } from '../../time-range/graph-time-range';
import {
  showsOneValuePerSeries,
  toMetricQueries,
  wholeRangePeriod,
  type MetricWidgetSettings,
} from '../metric-widget';
import {
  BarView,
  GaugeView,
  NumberView,
  PieView,
  StackedAreaView,
  TableView,
  formatMetricValue,
} from './metric-views';

interface MetricWidgetBodyProps {
  settings: MetricWidgetSettings;
  range: GraphTimeRange;
  /** Pixels for a chart, from the widget's height. */
  height: number;
  ariaLabel: string;
}

/** The data of a metric widget in its view: line, stacked area, number, gauge, bar, pie or table. */
export function MetricWidgetBody({ settings, range, height, ariaLabel }: MetricWidgetBodyProps) {
  const fallbackWindow = graphTimeWindow(range);
  const rangePeriod =
    settings.setPeriodToTimeRange && showsOneValuePerSeries(settings.view)
      ? wholeRangePeriod(fallbackWindow.startTime, fallbackWindow.endTime)
      : undefined;
  const queries = toMetricQueries(settings, rangePeriod);
  const metricData = useMetricQueries(range, queries);

  if (settings.rows.length === 0) {
    return (
      <Box color="text-body-secondary">This widget graphs no metrics Playground can show.</Box>
    );
  }
  if (!queries.some((query) => query.returnData !== false)) {
    return <Box color="text-body-secondary">Every metric of this widget is hidden.</Box>;
  }

  const series = metricData.data?.series ?? [];
  const startTime = metricData.data?.startTime ?? fallbackWindow.startTime;
  const endTime = metricData.data?.endTime ?? fallbackWindow.endTime;
  const status = metricData.isError ? 'error' : metricData.isPending ? 'loading' : 'finished';

  if (settings.view === 'line') {
    return (
      <MetricChart
        series={series}
        startTime={startTime}
        endTime={endTime}
        status={status}
        errorText={metricData.error?.message}
        onRecoveryClick={() => void metricData.refetch()}
        ariaLabel={ariaLabel}
        thresholds={settings.thresholds}
        valueFormatter={(value) => formatMetricValue(value)}
        height={height}
      />
    );
  }
  if (metricData.isError) {
    return (
      <Alert
        type="error"
        header="The metric data could not be loaded."
        action={<Button onClick={() => void metricData.refetch()}>Retry</Button>}
      >
        {metricData.error.message}
      </Alert>
    );
  }
  if (metricData.isPending) {
    return <StatusIndicator type="loading">Loading data</StatusIndicator>;
  }

  switch (settings.view) {
    case 'stacked':
      return (
        <StackedAreaView
          series={series}
          startTime={startTime}
          endTime={endTime}
          thresholds={settings.thresholds}
          ariaLabel={ariaLabel}
          height={height}
        />
      );
    case 'number':
      return <NumberView series={series} />;
    case 'gauge':
      return <GaugeView series={series} range={settings.gaugeRange} />;
    case 'bar':
      return <BarView series={series} ariaLabel={ariaLabel} height={height} />;
    case 'pie':
      return <PieView series={series} ariaLabel={ariaLabel} height={height} />;
    case 'table':
      return <TableView series={series} ariaLabel={ariaLabel} />;
  }
}
