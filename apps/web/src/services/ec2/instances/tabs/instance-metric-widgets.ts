import type { MetricSeries } from '../../../../components/MetricChart';

/** One graph of the instance Monitoring tab. */
export interface InstanceMetricWidget {
  id: string;
  title: string;
  unit: string;
  series: MetricSeries[];
}

/**
 * The console's graphs that the emulator has data for, in the console's order, keyed by the
 * series ids the API answers with. CPU credit graphs are left out: the emulator publishes no
 * CPU credit metrics.
 */
const INSTANCE_WIDGETS = [
  { id: 'cpuUtilization', title: 'CPU utilization (%)', unit: 'Percent' },
  { id: 'statusCheckFailed', title: 'Status check failed (any) (count)', unit: 'Count' },
  {
    id: 'statusCheckFailedInstance',
    title: 'Status check failed (instance) (count)',
    unit: 'Count',
  },
  { id: 'statusCheckFailedSystem', title: 'Status check failed (system) (count)', unit: 'Count' },
  { id: 'networkIn', title: 'Network in (bytes)', unit: 'Bytes' },
  { id: 'networkOut', title: 'Network out (bytes)', unit: 'Bytes' },
  { id: 'networkPacketsIn', title: 'Network packets in (count)', unit: 'Count' },
  { id: 'networkPacketsOut', title: 'Network packets out (count)', unit: 'Count' },
  { id: 'diskReadBytes', title: 'Disk reads (bytes)', unit: 'Bytes' },
  { id: 'diskReadOps', title: 'Disk read operations (operations)', unit: 'Count' },
  { id: 'diskWriteBytes', title: 'Disk writes (bytes)', unit: 'Bytes' },
  { id: 'diskWriteOps', title: 'Disk write operations (operations)', unit: 'Count' },
  { id: 'metadataNoToken', title: 'Metadata no token (count)', unit: 'Count' },
] as const;

/** Every graph, with an empty series when the API has none for it yet. */
export function buildInstanceMetricWidgets(
  metrics: readonly MetricSeries[],
): InstanceMetricWidget[] {
  return INSTANCE_WIDGETS.map((widget) => {
    const series = metrics.find((metric) => metric.id === widget.id);
    return { ...widget, series: series ? [series] : [] };
  });
}
