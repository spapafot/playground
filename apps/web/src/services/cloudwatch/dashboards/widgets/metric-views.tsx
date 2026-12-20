import AreaChart, { type AreaChartProps } from '@cloudscape-design/components/area-chart';
import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import MixedLineBarChart from '@cloudscape-design/components/mixed-line-bar-chart';
import PieChart from '@cloudscape-design/components/pie-chart';
import ProgressBar from '@cloudscape-design/components/progress-bar';
import Table from '@cloudscape-design/components/table';

import type { MetricSeries, MetricThreshold } from '../../../../components/MetricChart';
import { EMPTY_VALUE } from '../../../../config';
import type { GaugeRange } from '../metric-widget';

const MS_PER_DAY = 86_400_000;
const MAX_FRACTION_DIGITS = 2;
const PERCENT = 100;
/** Number widgets lay out up to this many values in a row. */
const MAX_NUMBER_COLUMNS = 4;

const NO_DATA = (
  <Box textAlign="center" color="inherit">
    <b>No data available.</b>
    <Box variant="p" color="inherit">
      Try adjusting the dashboard time range.
    </Box>
  </Box>
);

export function formatMetricValue(value: number | null): string {
  return value === null
    ? EMPTY_VALUE
    : value.toLocaleString('en-US', { maximumFractionDigits: MAX_FRACTION_DIGITS });
}

/** The most recent datapoint of a series, which number, gauge, bar and pie widgets show. */
export function latestValue(series: MetricSeries): number | null {
  return series.points.at(-1)?.value ?? null;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatTick(date: Date, showDate: boolean): string {
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  return showDate ? `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())} ${time}` : time;
}

interface ChartViewProps {
  series: readonly MetricSeries[];
  ariaLabel: string;
  height: number;
}

interface StackedAreaViewProps extends ChartViewProps {
  startTime: Date;
  endTime: Date;
  thresholds: readonly MetricThreshold[];
}

/**
 * The area series of a stacked chart. Stacked areas need every series on the same timestamps, so
 * a series without a datapoint at a time another series has counts as 0 there. Cloudscape checks
 * that the x-values match with ===, so every series shares the same Date objects.
 */
export function stackedAreaSeries(series: readonly MetricSeries[]): AreaChartProps.Series<Date>[] {
  const withData = series.filter((item) => item.points.length > 0);
  const timestamps = [
    ...new Set(withData.flatMap((item) => item.points.map((point) => point.timestamp))),
  ].sort();
  const xValues = timestamps.map((timestamp) => new Date(timestamp));
  return withData.map((item): AreaChartProps.Series<Date> => {
    const valueByTime = new Map(item.points.map((point) => [point.timestamp, point.value]));
    return {
      type: 'area',
      title: item.label,
      data: timestamps.map((timestamp, index) => ({
        x: xValues[index],
        y: valueByTime.get(timestamp) ?? 0,
      })),
      valueFormatter: (value) => formatMetricValue(value),
    };
  });
}

/** Stacked areas, with the thresholds as lines. */
export function StackedAreaView({
  series,
  startTime,
  endTime,
  thresholds,
  ariaLabel,
  height,
}: StackedAreaViewProps) {
  const areas = stackedAreaSeries(series);
  const chartSeries: AreaChartProps.Series<Date>[] = [
    ...areas,
    ...(areas.length > 0
      ? thresholds.map((threshold): AreaChartProps.Series<Date> => ({
          type: 'threshold',
          title: threshold.label,
          y: threshold.value,
        }))
      : []),
  ];
  const showDate = endTime.getTime() - startTime.getTime() > MS_PER_DAY;
  return (
    <AreaChart
      series={chartSeries}
      xScaleType="time"
      xDomain={[startTime, endTime]}
      xTickFormatter={(date) => formatTick(date, showDate)}
      yTickFormatter={(value) => formatMetricValue(value)}
      ariaLabel={ariaLabel}
      height={height}
      hideFilter
      empty={NO_DATA}
    />
  );
}

export function NumberView({ series }: { series: readonly MetricSeries[] }) {
  return (
    <ColumnLayout
      columns={Math.min(MAX_NUMBER_COLUMNS, Math.max(1, series.length))}
      borders="vertical"
    >
      {series.map((item) => (
        <div key={item.id}>
          <Box variant="awsui-key-label">{item.label}</Box>
          <Box fontSize="display-l" fontWeight="light">
            {formatMetricValue(latestValue(item))}
          </Box>
        </div>
      ))}
    </ColumnLayout>
  );
}

export function GaugeView({
  series,
  range,
}: {
  series: readonly MetricSeries[];
  range: GaugeRange | null;
}) {
  if (!range) {
    return (
      <Box color="text-body-secondary">
        A gauge needs a minimum and a maximum. Edit the widget to set its gauge range.
      </Box>
    );
  }
  return (
    <div>
      {series.map((item) => {
        const value = latestValue(item);
        const share =
          value === null ? 0 : ((value - range.min) / (range.max - range.min)) * PERCENT;
        return (
          <ProgressBar
            key={item.id}
            label={item.label}
            value={Math.min(PERCENT, Math.max(0, share))}
            description={formatMetricValue(value)}
            additionalInfo={`${formatMetricValue(range.min)} to ${formatMetricValue(range.max)}`}
            ariaLabel={`${item.label} gauge`}
          />
        );
      })}
    </div>
  );
}

/** CloudWatch's bar view: one horizontal bar per series, at its latest value. */
export function BarView({ series, ariaLabel, height }: ChartViewProps) {
  const data = series.flatMap((item) => {
    const value = latestValue(item);
    return value === null ? [] : [{ x: item.label, y: value }];
  });
  return (
    <MixedLineBarChart
      series={data.length > 0 ? [{ type: 'bar', title: 'Value', data }] : []}
      xScaleType="categorical"
      horizontalBars
      hideFilter
      hideLegend
      ariaLabel={ariaLabel}
      height={height}
      yTickFormatter={(value) => formatMetricValue(value)}
      empty={NO_DATA}
    />
  );
}

export function PieView({ series, ariaLabel, height }: ChartViewProps) {
  const data = series.flatMap((item) => {
    const value = latestValue(item);
    return value === null || value <= 0 ? [] : [{ title: item.label, value }];
  });
  return (
    <PieChart
      data={data}
      ariaLabel={ariaLabel}
      size={height < 160 ? 'small' : 'medium'}
      hideFilter
      detailPopoverContent={(datum, sum) => [
        { key: 'Value', value: formatMetricValue(datum.value) },
        { key: 'Share', value: `${((datum.value / sum) * PERCENT).toFixed(0)}%` },
      ]}
      segmentDescription={(datum) => formatMetricValue(datum.value)}
      empty={NO_DATA}
    />
  );
}

function summarize(series: MetricSeries) {
  const values = series.points.map((point) => point.value);
  if (values.length === 0) return { last: null, min: null, max: null, average: null };
  return {
    last: latestValue(series),
    min: Math.min(...values),
    max: Math.max(...values),
    average: values.reduce((total, value) => total + value, 0) / values.length,
  };
}

export function TableView({ series, ariaLabel }: Omit<ChartViewProps, 'height'>) {
  return (
    <Table
      variant="borderless"
      ariaLabels={{ tableLabel: ariaLabel }}
      items={series.map((item) => ({ item, summary: summarize(item) }))}
      trackBy={({ item }) => item.id}
      empty={NO_DATA}
      columnDefinitions={[
        { id: 'label', header: 'Label', cell: ({ item }) => item.label, isRowHeader: true },
        { id: 'last', header: 'Last', cell: ({ summary }) => formatMetricValue(summary.last) },
        { id: 'min', header: 'Minimum', cell: ({ summary }) => formatMetricValue(summary.min) },
        { id: 'max', header: 'Maximum', cell: ({ summary }) => formatMetricValue(summary.max) },
        {
          id: 'average',
          header: 'Average',
          cell: ({ summary }) => formatMetricValue(summary.average),
        },
      ]}
    />
  );
}
