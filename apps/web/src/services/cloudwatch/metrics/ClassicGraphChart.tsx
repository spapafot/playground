import Alert from '@cloudscape-design/components/alert';
import AreaChart, { type AreaChartProps } from '@cloudscape-design/components/area-chart';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import LineChart from '@cloudscape-design/components/line-chart';
import type { MixedLineBarChartProps } from '@cloudscape-design/components/mixed-line-bar-chart';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { MetricSeries } from '../../../components/MetricChart';
import {
  BarView,
  NumberView,
  PieView,
  formatMetricValue,
} from '../dashboards/widgets/metric-views';
import type { GraphView, YAxisSettings } from './classic-graph';
import type { GraphSeries } from './metrics-types';
import type { GraphResult } from './MetricGraphPanel';

const MS_PER_DAY = 86_400_000;
const CHART_HEIGHT_PX = 300;

interface ClassicGraphChartProps {
  result: GraphResult;
  view: GraphView;
  yAxis: YAxisSettings;
  hideLegend: boolean;
  /** The graphed metrics' shared unit, shown on the y axis when it has no label. */
  unit: string | null;
  ariaLabel: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatTick(date: Date, showDate: boolean): string {
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  return showDate ? `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())} ${time}` : time;
}

/** The value the axis must reach: the highest point, or the highest stack for stacked areas. */
function dataExtent(series: readonly MetricSeries[], stacked: boolean): [number, number] {
  if (!stacked) {
    const values = series.flatMap((item) => item.points.map((point) => point.value));
    return values.length === 0 ? [0, 1] : [Math.min(0, ...values), Math.max(...values)];
  }
  const totals = new Map<string, number>();
  for (const point of series.flatMap((item) => item.points)) {
    totals.set(point.timestamp, (totals.get(point.timestamp) ?? 0) + point.value);
  }
  const values = [...totals.values()];
  return values.length === 0 ? [0, 1] : [Math.min(0, ...values), Math.max(...values)];
}

/** The y axis range: the Options tab's minimum and maximum, the data's for the one left out. */
export function yDomain(
  series: readonly MetricSeries[],
  yAxis: YAxisSettings,
  stacked: boolean,
): [number, number] | undefined {
  if (yAxis.min === undefined && yAxis.max === undefined) return undefined;
  const [dataMin, dataMax] = dataExtent(series, stacked);
  const min = yAxis.min ?? Math.min(dataMin, (yAxis.max ?? 0) - 1);
  const max = yAxis.max ?? Math.max(dataMax, min + 1);
  return [min, max];
}

const NO_DATA = (
  <Box textAlign="center" color="inherit">
    <b>No data available.</b>
    <Box variant="p" color="inherit">
      Try adjusting the time range.
    </Box>
  </Box>
);

/** The notes CloudWatch returned with the data, such as a data source's errors. */
function SeriesMessages({ series }: { series: readonly GraphSeries[] }) {
  const notes = series.flatMap((item) =>
    (item.messages ?? []).map((message) => `${item.label}: ${message}`),
  );
  if (notes.length === 0) return null;
  return (
    <Alert type="warning" header="Some queries returned messages">
      {[...new Set(notes)].map((note) => (
        <div key={note}>{note}</div>
      ))}
    </Alert>
  );
}

/**
 * The Metrics page's graph in the view the Options tab chose, with its y axis label, range and
 * legend. Number, bar and pie show each series' latest value.
 */
export function ClassicGraphChart({
  result,
  view,
  yAxis,
  hideLegend,
  unit,
  ariaLabel,
}: ClassicGraphChartProps) {
  const { series, startTime, endTime, status } = result;
  const withData = series.filter((item) => item.points.length > 0);
  const showDate = endTime.getTime() - startTime.getTime() > MS_PER_DAY;
  const yTitle = yAxis.label.trim() !== '' ? yAxis.label.trim() : yAxis.showUnits ? unit : null;
  const common = {
    xScaleType: 'time' as const,
    xDomain: [startTime, endTime],
    xTickFormatter: (date: Date) => formatTick(date, showDate),
    yTickFormatter: (value: number) => formatMetricValue(value),
    yTitle: yTitle ?? undefined,
    ariaLabel,
    height: CHART_HEIGHT_PX,
    hideFilter: true,
    hideLegend,
    statusType: status,
    loadingText: 'Loading chart',
    errorText: result.errorText,
    recoveryText: 'Retry',
    onRecoveryClick: result.onRetry,
    empty: NO_DATA,
  };

  function renderChart() {
    if (view === 'line') {
      const lines = withData.map((item): MixedLineBarChartProps.LineDataSeries<Date> => ({
        type: 'line',
        title: item.label,
        data: item.points.map((point) => ({ x: new Date(point.timestamp), y: point.value })),
        valueFormatter: (value) => formatMetricValue(value),
      }));
      return <LineChart {...common} series={lines} yDomain={yDomain(series, yAxis, false)} />;
    }
    if (view === 'stacked') {
      // Stacked areas need every series on the same timestamps; a missing point counts as 0
      const timestamps = [
        ...new Set(withData.flatMap((item) => item.points.map((point) => point.timestamp))),
      ].sort();
      const areas = withData.map((item): AreaChartProps.Series<Date> => {
        const valueByTime = new Map(item.points.map((point) => [point.timestamp, point.value]));
        return {
          type: 'area',
          title: item.label,
          data: timestamps.map((time) => ({ x: new Date(time), y: valueByTime.get(time) ?? 0 })),
          valueFormatter: (value) => formatMetricValue(value),
        };
      });
      return <AreaChart {...common} series={areas} yDomain={yDomain(series, yAxis, true)} />;
    }
    if (status === 'error') {
      return (
        <Alert
          type="error"
          header="The metric data could not be loaded."
          action={<Button onClick={result.onRetry}>Retry</Button>}
        >
          {result.errorText}
        </Alert>
      );
    }
    if (status === 'loading') {
      return <StatusIndicator type="loading">Loading data</StatusIndicator>;
    }
    if (view === 'number') return <NumberView series={series} />;
    if (view === 'bar') {
      return <BarView series={series} ariaLabel={ariaLabel} height={CHART_HEIGHT_PX} />;
    }
    return <PieView series={series} ariaLabel={ariaLabel} height={CHART_HEIGHT_PX} />;
  }

  return (
    <SpaceBetween size="s">
      <SeriesMessages series={series} />
      {renderChart()}
    </SpaceBetween>
  );
}
