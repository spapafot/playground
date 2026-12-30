import type { MetricSeries } from '../../../components/MetricChart';

const BYTES_PER_MIB = 1024 * 1024;

type WidgetValue = 'MiB/second' | 'Milliseconds' | 'Count' | 'Ratio';

interface WidgetDefinition {
  /** The ID of the series that the API answers with. */
  id: string;
  title: string;
  value: WidgetValue;
}

/**
 * The console's graphs in its order. It has more of them, whose metrics the emulator doesn't
 * write: the latencies and the exceeded throughput.
 */
const STREAM_WIDGETS: readonly WidgetDefinition[] = [
  { id: 'getRecordsBytes', title: 'GetRecords - sum', value: 'MiB/second' },
  {
    id: 'getRecordsIteratorAge',
    title: 'GetRecords iterator age - maximum',
    value: 'Milliseconds',
  },
  { id: 'getRecordsRecords', title: 'GetRecords - sum', value: 'Count' },
  { id: 'getRecordsSuccess', title: 'GetRecords success - average', value: 'Ratio' },
  { id: 'incomingBytes', title: 'Incoming data - sum', value: 'MiB/second' },
  { id: 'incomingRecords', title: 'Incoming data - sum', value: 'Count' },
  { id: 'putRecordBytes', title: 'PutRecord - sum', value: 'MiB/second' },
  { id: 'putRecordSuccess', title: 'PutRecord success - average', value: 'Ratio' },
  { id: 'putRecordsBytes', title: 'PutRecords - sum', value: 'MiB/second' },
  { id: 'putRecordsSuccessful', title: 'PutRecords successful records - sum', value: 'Count' },
  { id: 'putRecordsFailed', title: 'PutRecords failed records - sum', value: 'Count' },
  { id: 'putRecordsThrottled', title: 'PutRecords throttled records - sum', value: 'Count' },
];

export interface StreamMetricWidget {
  id: string;
  title: string;
  unit: string;
  series: MetricSeries[];
}

/** The bytes of a period as the average rate in it. */
function toRate(series: MetricSeries, periodSeconds: number): MetricSeries {
  return {
    ...series,
    points: series.points.map((point) => ({
      ...point,
      value: point.value / periodSeconds / BYTES_PER_MIB,
    })),
  };
}

/** Every graph, with no series when the API has none for it yet. */
export function buildStreamMetricWidgets(
  metrics: readonly MetricSeries[],
  periodSeconds: number,
): StreamMetricWidget[] {
  return STREAM_WIDGETS.map(({ id, title, value }) => {
    const series = metrics.find((metric) => metric.id === id);
    const shown = series && value === 'MiB/second' ? toRate(series, periodSeconds) : series;
    return { id, title: `${title} (${value})`, unit: value, series: shown ? [shown] : [] };
  });
}
