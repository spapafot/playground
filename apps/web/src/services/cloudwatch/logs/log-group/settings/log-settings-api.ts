import { request } from '../../../../../api/client';
import { logGroupApiPath, toQueryString } from '../../logs-api';
import type {
  Anomaly,
  AnomalyDetector,
  ContributorInsightsRule,
  ContributorInsightsRuleInput,
  ContributorReport,
  CreateAnomalyDetectorInput,
  CreateSubscriptionFilterInput,
  DataProtectionPolicy,
  DataProtectionPolicyInput,
  DataSourceSummary,
  FieldIndexSettings,
  LogGroupSettingsDetail,
  LogGroupSettingsSummary,
  MetricFilter,
  MetricFilterInput,
  MetricFilterTestMatch,
  SubscriptionFilter,
  TransformedEvent,
  Transformer,
  TransformerProcessor,
  UpdateAnomalyDetectorInput,
} from './log-settings-types';

function metricFilterPath(logGroupName: string, filterName: string): string {
  return `${logGroupApiPath(logGroupName)}/metric-filters/${encodeURIComponent(filterName)}`;
}

function detectorPath(arn: string): string {
  return `/cloudwatch/anomaly-detectors/${encodeURIComponent(arn)}`;
}

function rulePath(name: string): string {
  return `/cloudwatch/contributor-insights-rules/${encodeURIComponent(name)}`;
}

export const logSettingsApi = {
  listSettingsSummaries: async () =>
    (
      await request<{ logGroupSettings: LogGroupSettingsSummary[] }>(
        '/cloudwatch/log-group-settings',
      )
    ).logGroupSettings,
  getSettings: async (logGroupName: string) =>
    (
      await request<{ settings: LogGroupSettingsDetail }>(
        `${logGroupApiPath(logGroupName)}/settings`,
      )
    ).settings,
  listDataSources: async () =>
    (await request<{ dataSources: DataSourceSummary[] }>('/cloudwatch/log-data-sources'))
      .dataSources,

  listMetricFilters: async (logGroupName: string) =>
    (
      await request<{ metricFilters: MetricFilter[] }>(
        `${logGroupApiPath(logGroupName)}/metric-filters`,
      )
    ).metricFilters,
  getMetricFilter: async (logGroupName: string, filterName: string) =>
    (await request<{ metricFilter: MetricFilter }>(metricFilterPath(logGroupName, filterName)))
      .metricFilter,
  createMetricFilter: async (logGroupName: string, input: MetricFilterInput & { name: string }) =>
    (
      await request<{ metricFilter: MetricFilter }>(
        `${logGroupApiPath(logGroupName)}/metric-filters`,
        { method: 'POST', body: input },
      )
    ).metricFilter,
  updateMetricFilter: async (logGroupName: string, filterName: string, input: MetricFilterInput) =>
    (
      await request<{ metricFilter: MetricFilter }>(metricFilterPath(logGroupName, filterName), {
        method: 'PUT',
        body: input,
      })
    ).metricFilter,
  deleteMetricFilter: (logGroupName: string, filterName: string) =>
    request<void>(metricFilterPath(logGroupName, filterName), { method: 'DELETE' }),
  testMetricFilter: async (filterPattern: string, logEventMessages: string[]) =>
    (
      await request<{ matches: MetricFilterTestMatch[] }>('/cloudwatch/metric-filters/test', {
        method: 'POST',
        body: { filterPattern, logEventMessages },
      })
    ).matches,

  listSubscriptionFilters: async (logGroupName: string) =>
    (
      await request<{ subscriptionFilters: SubscriptionFilter[] }>(
        `${logGroupApiPath(logGroupName)}/subscription-filters`,
      )
    ).subscriptionFilters,
  createSubscriptionFilter: async (logGroupName: string, input: CreateSubscriptionFilterInput) =>
    (
      await request<{ subscriptionFilter: SubscriptionFilter }>(
        `${logGroupApiPath(logGroupName)}/subscription-filters`,
        { method: 'POST', body: input },
      )
    ).subscriptionFilter,
  updateSubscriptionFilter: async (
    logGroupName: string,
    filterName: string,
    input: Omit<CreateSubscriptionFilterInput, 'name'>,
  ) =>
    (
      await request<{ subscriptionFilter: SubscriptionFilter }>(
        `${logGroupApiPath(logGroupName)}/subscription-filters/${encodeURIComponent(filterName)}`,
        { method: 'PUT', body: input },
      )
    ).subscriptionFilter,
  deleteSubscriptionFilter: (logGroupName: string, filterName: string) =>
    request<void>(
      `${logGroupApiPath(logGroupName)}/subscription-filters/${encodeURIComponent(filterName)}`,
      { method: 'DELETE' },
    ),

  getDataProtectionPolicy: async (logGroupName: string) =>
    (
      await request<{ policy: DataProtectionPolicy | null }>(
        `${logGroupApiPath(logGroupName)}/data-protection-policy`,
      )
    ).policy,
  putDataProtectionPolicy: async (logGroupName: string, input: DataProtectionPolicyInput) =>
    (
      await request<{ policy: DataProtectionPolicy }>(
        `${logGroupApiPath(logGroupName)}/data-protection-policy`,
        { method: 'PUT', body: input },
      )
    ).policy,
  deleteDataProtectionPolicy: (logGroupName: string) =>
    request<void>(`${logGroupApiPath(logGroupName)}/data-protection-policy`, { method: 'DELETE' }),

  getFieldIndexes: (logGroupName: string) =>
    request<FieldIndexSettings>(`${logGroupApiPath(logGroupName)}/field-indexes`),
  putIndexPolicy: (logGroupName: string, fields: string[]) =>
    request<void>(`${logGroupApiPath(logGroupName)}/index-policy`, {
      method: 'PUT',
      body: { fields },
    }),
  deleteIndexPolicy: (logGroupName: string) =>
    request<void>(`${logGroupApiPath(logGroupName)}/index-policy`, { method: 'DELETE' }),

  getTransformer: async (logGroupName: string) =>
    (
      await request<{ transformer: Transformer | null }>(
        `${logGroupApiPath(logGroupName)}/transformer`,
      )
    ).transformer,
  putTransformer: (logGroupName: string, processors: TransformerProcessor[]) =>
    request<void>(`${logGroupApiPath(logGroupName)}/transformer`, {
      method: 'PUT',
      body: { processors },
    }),
  deleteTransformer: (logGroupName: string) =>
    request<void>(`${logGroupApiPath(logGroupName)}/transformer`, { method: 'DELETE' }),
  testTransformer: async (processors: TransformerProcessor[], logEventMessages: string[]) =>
    (
      await request<{ transformedLogs: TransformedEvent[] }>('/cloudwatch/transformers/test', {
        method: 'POST',
        body: { processors, logEventMessages },
      })
    ).transformedLogs,

  listAnomalyDetectors: async (logGroupName?: string) =>
    (
      await request<{ anomalyDetectors: AnomalyDetector[] }>(
        logGroupName
          ? `${logGroupApiPath(logGroupName)}/anomaly-detectors`
          : '/cloudwatch/anomaly-detectors',
      )
    ).anomalyDetectors,
  createAnomalyDetector: async (input: CreateAnomalyDetectorInput) =>
    (
      await request<{ anomalyDetector: AnomalyDetector }>('/cloudwatch/anomaly-detectors', {
        method: 'POST',
        body: input,
      })
    ).anomalyDetector,
  updateAnomalyDetector: (arn: string, input: UpdateAnomalyDetectorInput) =>
    request<void>(detectorPath(arn), { method: 'PUT', body: input }),
  deleteAnomalyDetector: (arn: string) => request<void>(detectorPath(arn), { method: 'DELETE' }),
  listAnomalies: async () =>
    (await request<{ anomalies: Anomaly[] }>('/cloudwatch/anomalies')).anomalies,

  listContributorInsightsRules: async (logGroupName: string) =>
    (
      await request<{ rules: ContributorInsightsRule[] }>(
        `${logGroupApiPath(logGroupName)}/contributor-insights-rules`,
      )
    ).rules,
  createContributorInsightsRule: async (input: ContributorInsightsRuleInput) =>
    (
      await request<{ rule: ContributorInsightsRule }>('/cloudwatch/contributor-insights-rules', {
        method: 'POST',
        body: input,
      })
    ).rule,
  updateContributorInsightsRule: async (
    name: string,
    input: Omit<ContributorInsightsRuleInput, 'name'>,
  ) =>
    (
      await request<{ rule: ContributorInsightsRule }>(rulePath(name), {
        method: 'PUT',
        body: input,
      })
    ).rule,
  setContributorInsightsRuleEnabled: (name: string, enabled: boolean) =>
    request<void>(`${rulePath(name)}/state`, { method: 'PUT', body: { enabled } }),
  deleteContributorInsightsRule: (name: string) =>
    request<void>(rulePath(name), { method: 'DELETE' }),
  getContributorReport: async (name: string, startTime: number, endTime: number, period: number) =>
    (
      await request<{ report: ContributorReport }>(
        `${rulePath(name)}/report${toQueryString([
          ['startTime', startTime],
          ['endTime', endTime],
          ['period', period],
        ])}`,
      )
    ).report,
};
