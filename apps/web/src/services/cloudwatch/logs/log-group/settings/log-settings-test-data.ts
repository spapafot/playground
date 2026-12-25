import { logGroupApiPath } from '../../logs-api';
import type {
  AnomalyDetector,
  ContributorInsightsRule,
  IndexPolicy,
  LogGroupSettingsDetail,
  LogGroupSettingsSummary,
  MetricFilter,
  SubscriptionFilter,
} from './log-settings-types';

export const DETECTOR_ARN = 'arn:aws:logs:us-east-1:000000000000:anomaly-detector:abc-123';

export const logSettingsApiUrls = {
  summaries: '/api/cloudwatch/log-group-settings',
  dataSources: '/api/cloudwatch/log-data-sources',
  settings: (group: string) => `/api${logGroupApiPath(group)}/settings`,
  metricFilters: (group: string) => `/api${logGroupApiPath(group)}/metric-filters`,
  metricFilter: (group: string, filter: string) =>
    `/api${logGroupApiPath(group)}/metric-filters/${encodeURIComponent(filter)}`,
  metricFilterTest: '/api/cloudwatch/metric-filters/test',
  subscriptionFilters: (group: string) => `/api${logGroupApiPath(group)}/subscription-filters`,
  dataProtection: (group: string) => `/api${logGroupApiPath(group)}/data-protection-policy`,
  fieldIndexes: (group: string) => `/api${logGroupApiPath(group)}/field-indexes`,
  indexPolicy: (group: string) => `/api${logGroupApiPath(group)}/index-policy`,
  transformer: (group: string) => `/api${logGroupApiPath(group)}/transformer`,
  groupAnomalyDetectors: (group: string) => `/api${logGroupApiPath(group)}/anomaly-detectors`,
  anomalyDetectors: '/api/cloudwatch/anomaly-detectors',
  anomalyDetector: (arn: string) => `/api/cloudwatch/anomaly-detectors/${encodeURIComponent(arn)}`,
  anomalies: '/api/cloudwatch/anomalies',
  groupRules: (group: string) => `/api${logGroupApiPath(group)}/contributor-insights-rules`,
  serviceRoles: '/api/cloudwatch/service-roles',
};

export function createSettingsSummary(
  name: string,
  overrides: Partial<LogGroupSettingsSummary> = {},
): LogGroupSettingsSummary {
  return {
    name,
    dataProtectionStatus: null,
    bearerTokenAuthentication: false,
    accountRetentionPolicy: null,
    subscriptionFilterCount: 0,
    anomalyDetectorCount: 0,
    contributorInsightsRuleCount: 0,
    sensitiveDataCount: 0,
    ...overrides,
  };
}

export function createSettingsDetail(
  name: string,
  overrides: Partial<LogGroupSettingsDetail> = {},
): LogGroupSettingsDetail {
  return {
    ...createSettingsSummary(name),
    hasTransformer: false,
    customFieldIndexCount: 0,
    syslogIngestion: false,
    ...overrides,
  };
}

export function createMetricFilter(
  name: string,
  overrides: Partial<MetricFilter> = {},
): MetricFilter {
  return {
    name,
    logGroupName: '/aws/lambda/my-fn',
    filterPattern: 'ERROR',
    metricNamespace: 'Orders',
    metricName: 'Errors',
    metricValue: '1',
    defaultValue: 0,
    unit: null,
    dimensions: {},
    applyOnTransformedLogs: false,
    creationTime: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function createSubscriptionFilter(
  name: string,
  overrides: Partial<SubscriptionFilter> = {},
): SubscriptionFilter {
  return {
    name,
    logGroupName: '/aws/lambda/my-fn',
    filterPattern: '',
    destinationArn: 'arn:aws:lambda:us-east-1:000000000000:function:shipper',
    destinationType: 'Lambda',
    roleArn: null,
    distribution: 'ByLogStream',
    applyOnTransformedLogs: false,
    creationTime: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function createIndexPolicy(fields: string[], typedFields: string[] = []): IndexPolicy {
  return { fields, typedFields, source: 'LOG_GROUP', lastUpdateTime: null };
}

export function createContributorInsightsRule(
  overrides: Partial<ContributorInsightsRule> = {},
): ContributorInsightsRule {
  return {
    name: 'top-users',
    logGroupNames: ['/aws/lambda/my-fn'],
    logFormat: 'JSON',
    keys: ['$.user'],
    aggregateOn: 'Count',
    valueField: null,
    filters: [{ match: '$.status', operator: 'In', values: ['500'] }],
    enabled: false,
    definition: '{}',
    ...overrides,
  };
}

export function createAnomalyDetector(overrides: Partial<AnomalyDetector> = {}): AnomalyDetector {
  return {
    arn: DETECTOR_ARN,
    name: 'orders-detector',
    logGroupNames: ['/aws/lambda/my-fn'],
    evaluationFrequency: 'FIVE_MIN',
    filterPattern: '',
    status: 'TRAINING',
    anomalyVisibilityTime: 7,
    creationTime: '2026-12-01T10:00:00.000Z',
    lastModifiedTime: null,
    ...overrides,
  };
}
