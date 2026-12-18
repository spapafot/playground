import type { MetricSeries } from '../../components/MetricChart';
import type { AlarmSummary } from './alarms/alarms-types';
import type { DashboardDetail, DashboardSummary } from './dashboards/dashboards-api';
import type { MetricSummary } from './metrics/metrics-types';

export const CUSTOM_NAMESPACE = 'Playground/orders';
const ALARM_ARN_PREFIX = 'arn:aws:cloudwatch:us-east-1:000000000000:alarm';
export const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:alerts';

export const cloudwatchApiUrls = {
  metrics: '/api/cloudwatch/metrics',
  metricData: '/api/cloudwatch/metric-data',
  alarms: '/api/cloudwatch/alarms',
  alarm: (name: string) => `/api/cloudwatch/alarms/${encodeURIComponent(name)}`,
  dashboards: '/api/cloudwatch/dashboards',
  dashboard: (name: string) => `/api/cloudwatch/dashboards/${encodeURIComponent(name)}`,
  snsTopics: '/api/sns/topics',
};

export const latencyMetric: MetricSummary = {
  namespace: CUSTOM_NAMESPACE,
  metricName: 'Latency',
  dimensions: [{ name: 'Api', value: 'orders' }],
};

export const errorsMetric: MetricSummary = {
  namespace: CUSTOM_NAMESPACE,
  metricName: 'Errors',
  dimensions: [{ name: 'Api', value: 'orders' }],
};

export const lambdaDurationMetric: MetricSummary = {
  namespace: 'AWS/Lambda',
  metricName: 'Duration',
  dimensions: [{ name: 'FunctionName', value: 'orders-fn' }],
};

export const lambdaInvocationsTotal: MetricSummary = {
  namespace: 'AWS/Lambda',
  metricName: 'Invocations',
  dimensions: [],
};

export const allMetrics = [
  latencyMetric,
  errorsMetric,
  lambdaDurationMetric,
  lambdaInvocationsTotal,
];

export function createSeries(label: string, values: number[] = [12, 15]): MetricSeries {
  return {
    id: 'm0',
    label,
    points: values.map((value, index) => ({
      timestamp: new Date(Date.UTC(2026, 10, 15, 8, index)).toISOString(),
      value,
    })),
  };
}

export function createAlarm(name: string, overrides: Partial<AlarmSummary> = {}): AlarmSummary {
  return {
    name,
    arn: `${ALARM_ARN_PREFIX}:${name}`,
    type: 'MetricAlarm',
    description: null,
    state: 'OK',
    stateReason: 'Threshold Crossed: 1 out of the last 1 datapoints was not greater than 10.',
    stateUpdatedTimestamp: '2026-11-15T08:29:02.475Z',
    configurationUpdatedTimestamp: '2026-11-15T08:29:01.973Z',
    actionsEnabled: true,
    alarmActions: [],
    okActions: [],
    insufficientDataActions: [],
    namespace: CUSTOM_NAMESPACE,
    metricName: 'Latency',
    dimensions: [{ name: 'Api', value: 'orders' }],
    statistic: 'Average',
    period: 300,
    unit: null,
    evaluationPeriods: 1,
    datapointsToAlarm: null,
    threshold: 10,
    comparisonOperator: 'GreaterThanThreshold',
    treatMissingData: 'missing',
    alarmRule: null,
    actionsSuppressor: null,
    actionsSuppressorWaitPeriod: null,
    actionsSuppressorExtensionPeriod: null,
    actionsSuppressedBy: null,
    actionsSuppressedReason: null,
    ...overrides,
  };
}

export function createDashboardSummary(name: string): DashboardSummary {
  return {
    name,
    arn: `arn:aws:cloudwatch::000000000000:dashboard/${name}`,
    lastModified: '2026-11-15T08:29:46.844Z',
    size: 14,
  };
}

export function createDashboardDetail(name: string, body: unknown): DashboardDetail {
  return {
    name,
    arn: `arn:aws:cloudwatch::000000000000:dashboard/${name}`,
    body: JSON.stringify(body),
  };
}
