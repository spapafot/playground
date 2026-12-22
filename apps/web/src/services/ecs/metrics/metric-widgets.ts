import type { EcsMetricWidget } from './EcsMetricsContainer';

const INSIGHTS_USAGE_WIDGETS: readonly EcsMetricWidget[] = [
  { title: 'CPU', unit: 'CPU units', seriesIds: ['cpuUtilized', 'cpuReserved'] },
  { title: 'Memory', unit: 'Megabytes', seriesIds: ['memoryUtilized', 'memoryReserved'] },
  { title: 'Network', unit: 'Bytes/Second', seriesIds: ['networkRxBytes', 'networkTxBytes'] },
  { title: 'Storage', unit: 'Bytes', seriesIds: ['storageReadBytes', 'storageWriteBytes'] },
];

export const CLUSTER_WIDGETS: readonly EcsMetricWidget[] = [
  ...INSIGHTS_USAGE_WIDGETS,
  { title: 'Task count', unit: 'Count', seriesIds: ['taskCount'] },
  { title: 'Service count', unit: 'Count', seriesIds: ['serviceCount'] },
];

export const SERVICE_WIDGETS: readonly EcsMetricWidget[] = [
  { title: 'CPU utilization', unit: 'Percent', seriesIds: ['cpuUtilization'] },
  { title: 'Memory utilization', unit: 'Percent', seriesIds: ['memoryUtilization'] },
];

export const SERVICE_INSIGHTS_WIDGETS: readonly EcsMetricWidget[] = [
  {
    title: 'Task count',
    unit: 'Count',
    seriesIds: ['desiredTaskCount', 'runningTaskCount', 'pendingTaskCount'],
  },
  ...INSIGHTS_USAGE_WIDGETS,
];
