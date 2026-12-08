import type { MetricSeries } from '../../../components/MetricChart';

/** One graph of the Monitoring tab. */
export interface QueueMetricWidget {
  id: string;
  title: string;
  unit: string;
  series: MetricSeries[];
}

/** The console's graphs in its order, keyed by the series ids the API answers with. */
const QUEUE_WIDGETS = [
  { id: 'messagesVisible', title: 'Approximate Number Of Messages Visible', unit: 'Count' },
  { id: 'ageOfOldestMessage', title: 'Approximate Age Of Oldest Message', unit: 'Seconds' },
  {
    id: 'messagesNotVisible',
    title: 'Approximate Number Of Messages Not Visible',
    unit: 'Count',
  },
  { id: 'messagesDelayed', title: 'Approximate Number Of Messages Delayed', unit: 'Count' },
  { id: 'messagesSent', title: 'Number Of Messages Sent', unit: 'Count' },
  { id: 'messagesReceived', title: 'Number Of Messages Received', unit: 'Count' },
  { id: 'messagesDeleted', title: 'Number Of Messages Deleted', unit: 'Count' },
  { id: 'emptyReceives', title: 'Number Of Empty Receives', unit: 'Count' },
  { id: 'sentMessageSize', title: 'Sent Message Size', unit: 'Bytes' },
] as const;

/** Every graph, with an empty series when the API has none for it yet. */
export function buildQueueMetricWidgets(metrics: readonly MetricSeries[]): QueueMetricWidget[] {
  return QUEUE_WIDGETS.map((widget) => {
    const series = metrics.find((metric) => metric.id === widget.id);
    return { ...widget, series: series ? [series] : [] };
  });
}
