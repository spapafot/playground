import {
  GetInstanceMetricDataCommand,
  type InstanceMetricName,
  type MetricDatapoint,
  type MetricStatistic,
  type MetricUnit,
} from '@aws-sdk/client-lightsail';
import type { MetricPoint, MetricSeries } from '../../cloudwatch/metrics/metrics-service.js';
import type { LightsailContext } from '../lightsail-context.js';
import type { MetricWindow } from '../storage/buckets-service.js';

const SECONDS_PER_MINUTE = 60;

interface InstanceMetric {
  metricName: InstanceMetricName;
  label: string;
  /** The emulator refuses any unit but the metric's own. */
  unit: MetricUnit;
  /** The statistic the graph shows, the one Lightsail's alarms on the metric use. */
  statistic: MetricStatistic;
  /** Multiplies each value, for graphs in another unit than the metric's. */
  scale?: number;
}

/**
 * The console's instance graphs. BurstCapacityTime is published in seconds and graphed in
 * minutes ("Burst capacity minutes").
 */
export const INSTANCE_METRICS: readonly InstanceMetric[] = [
  { metricName: 'CPUUtilization', label: 'CPU utilization', unit: 'Percent', statistic: 'Average' },
  { metricName: 'NetworkIn', label: 'Network in', unit: 'Bytes', statistic: 'Sum' },
  { metricName: 'NetworkOut', label: 'Network out', unit: 'Bytes', statistic: 'Sum' },
  {
    metricName: 'StatusCheckFailed',
    label: 'Status check failures',
    unit: 'Count',
    statistic: 'Sum',
  },
  {
    metricName: 'StatusCheckFailed_Instance',
    label: 'Instance status check failures',
    unit: 'Count',
    statistic: 'Sum',
  },
  {
    metricName: 'StatusCheckFailed_System',
    label: 'System status check failures',
    unit: 'Count',
    statistic: 'Sum',
  },
  {
    metricName: 'BurstCapacityTime',
    label: 'Burst capacity minutes',
    unit: 'Seconds',
    statistic: 'Average',
    scale: 1 / SECONDS_PER_MINUTE,
  },
  {
    metricName: 'BurstCapacityPercentage',
    label: 'Burst capacity percentage',
    unit: 'Percent',
    statistic: 'Average',
  },
  {
    metricName: 'MetadataNoToken',
    label: 'Instance metadata service no token',
    unit: 'Count',
    statistic: 'Sum',
  },
];

export const INSTANCE_METRIC_NAMES = INSTANCE_METRICS.map((metric) => metric.metricName) as [
  InstanceMetricName,
  ...InstanceMetricName[],
];

function statisticValue(point: MetricDatapoint, statistic: MetricStatistic): number {
  switch (statistic) {
    case 'Average':
      return point.average ?? 0;
    case 'Maximum':
      return point.maximum ?? 0;
    case 'Minimum':
      return point.minimum ?? 0;
    case 'SampleCount':
      return point.sampleCount ?? 0;
    case 'Sum':
      return point.sum ?? 0;
    default:
      return 0;
  }
}

/** Points ascending by time, of the metric's statistic and in its graph unit. */
export function toInstanceMetricPoints(
  datapoints: readonly MetricDatapoint[] | undefined,
  statistic: MetricStatistic,
  scale = 1,
): MetricPoint[] {
  return (datapoints ?? [])
    .filter(
      (point): point is MetricDatapoint & { timestamp: Date } => point.timestamp !== undefined,
    )
    .map((point) => ({
      timestamp: point.timestamp.toISOString(),
      value: statisticValue(point, statistic) * scale,
    }))
    .sort((first, second) => first.timestamp.localeCompare(second.timestamp));
}

/** One instance metric over the window; the emulator answers one 0-valued datapoint per call. */
export async function getInstanceMetric(
  context: LightsailContext,
  instanceName: string,
  metricName: InstanceMetricName,
  window: MetricWindow,
): Promise<MetricSeries> {
  const metric = INSTANCE_METRICS.find((candidate) => candidate.metricName === metricName);
  // The route validates the name against INSTANCE_METRIC_NAMES
  if (!metric) throw new Error(`${metricName} is not an instance metric Playground graphs.`);
  const output = await context.lightsail().send(
    new GetInstanceMetricDataCommand({
      instanceName,
      metricName: metric.metricName,
      startTime: window.startTime,
      endTime: window.endTime,
      period: window.period,
      statistics: [metric.statistic],
      unit: metric.unit,
    }),
  );
  return {
    id: metric.metricName,
    label: metric.label,
    points: toInstanceMetricPoints(output.metricData, metric.statistic, metric.scale),
  };
}
