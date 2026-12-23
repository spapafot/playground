import type { MetricSeries } from '../../../../components/MetricChart';
import { DEFAULT_PERIOD_SECONDS } from '../../../cloudwatch/metrics/metrics-format';
import type { DashboardGraph } from '../alarms/AddToDashboardModal';
import { EC2_NAMESPACE, INSTANCE_ID_DIMENSION } from '../alarms/instance-alarm-model';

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

/** The metric each graph shows and how its samples are grouped, as the API reads them. */
const WIDGET_METRICS: Readonly<
  Record<(typeof INSTANCE_WIDGETS)[number]['id'], { metricName: string; stat: string }>
> = {
  cpuUtilization: { metricName: 'CPUUtilization', stat: 'Average' },
  statusCheckFailed: { metricName: 'StatusCheckFailed', stat: 'Maximum' },
  statusCheckFailedInstance: { metricName: 'StatusCheckFailed_Instance', stat: 'Maximum' },
  statusCheckFailedSystem: { metricName: 'StatusCheckFailed_System', stat: 'Maximum' },
  networkIn: { metricName: 'NetworkIn', stat: 'Sum' },
  networkOut: { metricName: 'NetworkOut', stat: 'Sum' },
  networkPacketsIn: { metricName: 'NetworkPacketsIn', stat: 'Sum' },
  networkPacketsOut: { metricName: 'NetworkPacketsOut', stat: 'Sum' },
  diskReadBytes: { metricName: 'DiskReadBytes', stat: 'Sum' },
  diskReadOps: { metricName: 'DiskReadOps', stat: 'Sum' },
  diskWriteBytes: { metricName: 'DiskWriteBytes', stat: 'Sum' },
  diskWriteOps: { metricName: 'DiskWriteOps', stat: 'Sum' },
  metadataNoToken: { metricName: 'MetadataNoToken', stat: 'Sum' },
};

/** The Monitoring tab's graphs as widgets of a CloudWatch dashboard. */
export function instanceDashboardGraphs(instanceId: string): DashboardGraph[] {
  return INSTANCE_WIDGETS.map((widget) => ({
    title: `${widget.title} - ${instanceId}`,
    metric: {
      ...WIDGET_METRICS[widget.id],
      namespace: EC2_NAMESPACE,
      dimensions: [{ name: INSTANCE_ID_DIMENSION, value: instanceId }],
      period: DEFAULT_PERIOD_SECONDS,
    },
  }));
}
