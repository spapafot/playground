import Box from '@cloudscape-design/components/box';
import LineChart from '@cloudscape-design/components/line-chart';
import type { MixedLineBarChartProps } from '@cloudscape-design/components/mixed-line-bar-chart';

/** One datapoint of a metric, as the API returns it (ISO timestamp). */
export interface MetricPoint {
  timestamp: string;
  value: number;
}

/**
 * A graphed metric, shared by every API route that returns metric data (CloudWatch metrics,
 * Lambda monitoring). Points are in ascending time order.
 */
export interface MetricSeries {
  id: string;
  label: string;
  points: MetricPoint[];
}

export interface MetricThreshold {
  label: string;
  value: number;
}

interface MetricChartProps {
  series: readonly MetricSeries[];
  startTime: Date;
  endTime: Date;
  status: 'loading' | 'error' | 'finished';
  ariaLabel: string;
  /** Unit shown as the y axis title, for example "Milliseconds". */
  unit?: string;
  errorText?: string;
  onRecoveryClick?: () => void;
  /** Horizontal lines such as an alarm threshold. */
  thresholds?: readonly MetricThreshold[];
  valueFormatter?: (value: number) => string;
  height?: number;
  hideLegend?: boolean;
}

const DEFAULT_HEIGHT = 200;
const MS_PER_DAY = 86_400_000;
const SMALL_VALUE_DIGITS = 3;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** UTC ticks, as the console graphs default to "UTC timezone". Longer ranges show the date. */
function formatTick(date: Date, showDate: boolean): string {
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  return showDate ? `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())} ${time}` : time;
}

/** Two decimals, or as many as a value below one needs: response times are often 0.0025 seconds. */
export function formatMetricValue(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return Math.abs(value) < 1
    ? String(Number(value.toPrecision(SMALL_VALUE_DIGITS)))
    : value.toFixed(2);
}

/** A time series line chart in the console's metric graph style. */
export function MetricChart({
  series,
  startTime,
  endTime,
  status,
  ariaLabel,
  unit,
  errorText = 'The metric data could not be loaded.',
  onRecoveryClick,
  thresholds = [],
  valueFormatter = formatMetricValue,
  height = DEFAULT_HEIGHT,
  hideLegend,
}: MetricChartProps) {
  const showDate = endTime.getTime() - startTime.getTime() > MS_PER_DAY;
  const hasData = series.some((metric) => metric.points.length > 0);
  const chartSeries: (
    MixedLineBarChartProps.LineDataSeries<Date> | MixedLineBarChartProps.YThresholdSeries
  )[] = [
    ...series
      .filter((metric) => metric.points.length > 0)
      .map((metric): MixedLineBarChartProps.LineDataSeries<Date> => ({
        type: 'line',
        title: metric.label,
        data: metric.points.map((point) => ({ x: new Date(point.timestamp), y: point.value })),
        valueFormatter: (value) => valueFormatter(value),
      })),
    // Thresholds alone would draw a graph without data, so they only join real series
    ...(hasData
      ? thresholds.map((threshold): MixedLineBarChartProps.YThresholdSeries => ({
          type: 'threshold',
          title: threshold.label,
          y: threshold.value,
          valueFormatter: (value) => valueFormatter(value),
        }))
      : []),
  ];

  return (
    <LineChart
      series={chartSeries}
      xScaleType="time"
      xDomain={[startTime, endTime]}
      xTickFormatter={(date) => formatTick(date, showDate)}
      yTickFormatter={(value) => valueFormatter(value)}
      yTitle={unit}
      ariaLabel={ariaLabel}
      height={height}
      hideFilter
      hideLegend={hideLegend}
      statusType={status}
      loadingText="Loading chart"
      errorText={errorText}
      recoveryText="Retry"
      onRecoveryClick={onRecoveryClick}
      empty={
        <Box textAlign="center" color="inherit">
          <b>No data available.</b>
          <Box variant="p" color="inherit">
            Try adjusting the dashboard time range.
          </Box>
        </Box>
      }
    />
  );
}
