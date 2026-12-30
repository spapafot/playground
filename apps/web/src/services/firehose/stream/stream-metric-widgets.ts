import type { MetricSeries } from '../../../components/MetricChart';
import type { FirehoseStream } from '../firehose-types';

const PERCENT = 100;

type Conversion = 'perSecond' | 'percent';

interface WidgetDefinition {
  /** The ID of the series that the API answers with. */
  id: string;
  title: string;
  unit: string;
  conversion?: Conversion;
}

/**
 * The console's graphs in its order. It has two more, whose metrics the emulator doesn't write: the
 * put requests and the throttled records.
 */
const INCOMING_WIDGETS: readonly WidgetDefinition[] = [
  { id: 'incomingBytes', title: 'Incoming bytes', unit: 'Bytes', conversion: 'perSecond' },
  { id: 'incomingRecords', title: 'Incoming records', unit: 'Count', conversion: 'perSecond' },
];
const DELIVERY_WIDGETS: readonly WidgetDefinition[] = [
  {
    id: 'deliverySuccess',
    title: 'Delivery to Amazon S3 success',
    unit: 'Percentage',
    conversion: 'percent',
  },
  {
    id: 'deliveryFreshness',
    title: 'Delivery to Amazon S3 data freshness (Maximum)',
    unit: 'Seconds',
  },
  { id: 'deliveryRecords', title: 'Records delivered to Amazon S3 (Sum)', unit: 'Count' },
  { id: 'deliveryBytes', title: 'Bytes delivered to Amazon S3 (Sum)', unit: 'Bytes' },
];

/** The graphs that the emulator has data for: it counts only what is put, and only deliveries to S3. */
function widgetsOf(stream: Pick<FirehoseStream, 'kinesisSource' | 'destination'>) {
  return [
    ...(stream.kinesisSource ? [] : INCOMING_WIDGETS),
    ...(stream.destination.type === 'S3' ? DELIVERY_WIDGETS : []),
  ];
}

export interface StreamMetricWidget {
  id: string;
  title: string;
  unit: string;
  series: MetricSeries[];
}

function convert(
  series: MetricSeries,
  conversion: Conversion | undefined,
  periodSeconds: number,
): MetricSeries {
  if (!conversion) return series;
  const factor = conversion === 'percent' ? PERCENT : 1 / periodSeconds;
  return {
    ...series,
    label: conversion === 'perSecond' ? `${series.label} (per second average)` : series.label,
    points: series.points.map((point) => ({ ...point, value: point.value * factor })),
  };
}

/** Every graph of the stream, with no series when the API has none for it yet. */
export function buildStreamMetricWidgets(
  stream: Pick<FirehoseStream, 'kinesisSource' | 'destination'>,
  metrics: readonly MetricSeries[],
  periodSeconds: number,
): StreamMetricWidget[] {
  return widgetsOf(stream).map(({ id, title, unit, conversion }) => {
    const series = metrics.find((metric) => metric.id === id);
    return { id, title, unit, series: series ? [convert(series, conversion, periodSeconds)] : [] };
  });
}
