import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiError } from '../../../../../api/client';
import { queryKeys } from '../../../../../api/queries';
import { serviceRolesQueryKey } from '../../../../../components/service-role';
import { logsQueryKeys } from '../../logs-queries';
import { logSettingsApi } from './log-settings-api';
import { ruleSettings } from './rule-form';
import type {
  Anomaly,
  AnomalyDetector,
  AnomalyDetectorEdit,
  ContributorInsightsRule,
  ContributorInsightsRuleInput,
  ContributorReport,
  CreateAnomalyDetectorInput,
  CreateSubscriptionFilterInput,
  DataProtectionPolicy,
  DataProtectionPolicyEdit,
  DataSourceSummary,
  FieldIndexSettings,
  IndexPolicyEdit,
  LogGroupSettingsDetail,
  LogGroupSettingsSummary,
  MetricFilter,
  MetricFilterInput,
  SubscriptionFilter,
  Transformer,
  TransformerEdit,
} from './log-settings-types';

/** A group's settings sit under its detail key, so refreshing the group refreshes them too. */
function groupSetting(logGroupName: string, setting: string) {
  return [...logsQueryKeys.logGroup(logGroupName), setting] as const;
}

export const logSettingsQueryKeys = {
  summaries: ['cloudwatch', 'log-group-settings'] as const,
  dataSources: ['cloudwatch', 'log-data-sources'] as const,
  settings: (name: string) => groupSetting(name, 'settings'),
  metricFilters: (name: string) => groupSetting(name, 'metric-filters'),
  metricFilter: (name: string, filter: string) =>
    [...groupSetting(name, 'metric-filters'), filter] as const,
  subscriptionFilters: (name: string) => groupSetting(name, 'subscription-filters'),
  dataProtection: (name: string) => groupSetting(name, 'data-protection'),
  fieldIndexes: (name: string) => groupSetting(name, 'field-indexes'),
  transformer: (name: string) => groupSetting(name, 'transformer'),
  contributorInsights: (name: string) => groupSetting(name, 'contributor-insights'),
  contributorInsightsRule: (rule: string) =>
    ['cloudwatch', 'contributor-insights', rule, 'rule'] as const,
  contributorReport: (rule: string, window: number) =>
    ['cloudwatch', 'contributor-insights', rule, 'report', window] as const,
  /** Every detector list: all groups, or one group's. */
  anomalyDetectors: ['cloudwatch', 'anomaly-detectors'] as const,
  groupAnomalyDetectors: (name: string) => ['cloudwatch', 'anomaly-detectors', name] as const,
  anomalies: ['cloudwatch', 'anomalies'] as const,
};

/**
 * A changed setting can change the group's details (metric filter count, data protection), the
 * list's columns and the dashboard count, so all of them are refreshed.
 */
export function refreshGroup(queryClient: QueryClient, logGroupName: string): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: logsQueryKeys.logGroup(logGroupName) }),
    queryClient.invalidateQueries({ queryKey: logsQueryKeys.logGroups, exact: true }),
    queryClient.invalidateQueries({ queryKey: logSettingsQueryKeys.summaries }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useLogSettingsSummaries() {
  return useQuery<LogGroupSettingsSummary[], ApiError>({
    queryKey: logSettingsQueryKeys.summaries,
    queryFn: logSettingsApi.listSettingsSummaries,
  });
}

export function useLogGroupSettings(logGroupName: string) {
  return useQuery<LogGroupSettingsDetail, ApiError>({
    queryKey: logSettingsQueryKeys.settings(logGroupName),
    queryFn: () => logSettingsApi.getSettings(logGroupName),
  });
}

export function useLogDataSources() {
  return useQuery<DataSourceSummary[], ApiError>({
    queryKey: logSettingsQueryKeys.dataSources,
    queryFn: logSettingsApi.listDataSources,
  });
}

export function useMetricFilters(logGroupName: string) {
  return useQuery<MetricFilter[], ApiError>({
    queryKey: logSettingsQueryKeys.metricFilters(logGroupName),
    queryFn: () => logSettingsApi.listMetricFilters(logGroupName),
  });
}

type SavedMetricFilterInput = MetricFilterInput & { name: string };

export function useMetricFilter(logGroupName: string, filterName: string | undefined) {
  return useQuery<MetricFilter, ApiError>({
    queryKey: logSettingsQueryKeys.metricFilter(logGroupName, filterName ?? ''),
    queryFn: () => logSettingsApi.getMetricFilter(logGroupName, filterName ?? ''),
    enabled: filterName !== undefined,
  });
}

/** Creates a filter, or changes the one named in `edited`. */
export function useSaveMetricFilter(logGroupName: string, edited?: SavedMetricFilterInput) {
  const queryClient = useQueryClient();
  return useMutation<MetricFilter, ApiError, SavedMetricFilterInput>({
    mutationFn: (input) => {
      if (!edited) return logSettingsApi.createMetricFilter(logGroupName, input);
      const { name, ...loaded } = edited;
      return logSettingsApi.updateMetricFilter(logGroupName, name, { ...input, loaded });
    },
    // Also after a failure: the filter may have changed elsewhere
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useDeleteMetricFilter(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { name: string }>({
    mutationFn: ({ name }: { name: string }) =>
      logSettingsApi.deleteMetricFilter(logGroupName, name),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useSubscriptionFilters(logGroupName: string) {
  return useQuery<SubscriptionFilter[], ApiError>({
    queryKey: logSettingsQueryKeys.subscriptionFilters(logGroupName),
    queryFn: () => logSettingsApi.listSubscriptionFilters(logGroupName),
  });
}

/** Creates a filter, or changes the edited one, given as the dialog was opened with it. */
export function useSaveSubscriptionFilter(logGroupName: string, edited?: SubscriptionFilter) {
  const queryClient = useQueryClient();
  return useMutation<SubscriptionFilter, ApiError, CreateSubscriptionFilterInput>({
    mutationFn: (input: CreateSubscriptionFilterInput) => {
      if (!edited) return logSettingsApi.createSubscriptionFilter(logGroupName, input);
      return logSettingsApi.updateSubscriptionFilter(logGroupName, edited.name, {
        filterPattern: input.filterPattern,
        destination: input.destination,
        distribution: input.distribution,
        loaded: {
          filterPattern: edited.filterPattern,
          destinationArn: edited.destinationArn,
          roleArn: edited.roleArn,
          distribution: edited.distribution,
        },
      });
    },
    // A failed create may have made and removed a role, which the role picker lists
    onSettled: () =>
      Promise.all([
        refreshGroup(queryClient, logGroupName),
        queryClient.invalidateQueries({ queryKey: serviceRolesQueryKey('cloudwatch') }),
      ]),
  });
}

export function useDeleteSubscriptionFilter(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { name: string }>({
    mutationFn: ({ name }: { name: string }) =>
      logSettingsApi.deleteSubscriptionFilter(logGroupName, name),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useDataProtectionPolicy(logGroupName: string) {
  return useQuery<DataProtectionPolicy | null, ApiError>({
    queryKey: logSettingsQueryKeys.dataProtection(logGroupName),
    queryFn: () => logSettingsApi.getDataProtectionPolicy(logGroupName),
  });
}

export function useSaveDataProtectionPolicy(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<DataProtectionPolicy, ApiError, DataProtectionPolicyEdit>({
    mutationFn: (edit) => logSettingsApi.putDataProtectionPolicy(logGroupName, edit),
    // Also after a failure: the policy may have changed elsewhere
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useDeleteDataProtectionPolicy(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => logSettingsApi.deleteDataProtectionPolicy(logGroupName),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useFieldIndexes(logGroupName: string) {
  return useQuery<FieldIndexSettings, ApiError>({
    queryKey: logSettingsQueryKeys.fieldIndexes(logGroupName),
    queryFn: () => logSettingsApi.getFieldIndexes(logGroupName),
  });
}

export function useSaveIndexPolicy(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, IndexPolicyEdit>({
    mutationFn: (edit) => logSettingsApi.putIndexPolicy(logGroupName, edit),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useDeleteIndexPolicy(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => logSettingsApi.deleteIndexPolicy(logGroupName),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useTransformer(logGroupName: string) {
  return useQuery<Transformer | null, ApiError>({
    queryKey: logSettingsQueryKeys.transformer(logGroupName),
    queryFn: () => logSettingsApi.getTransformer(logGroupName),
  });
}

export function useSaveTransformer(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TransformerEdit>({
    mutationFn: (edit) => logSettingsApi.putTransformer(logGroupName, edit),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

export function useDeleteTransformer(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => logSettingsApi.deleteTransformer(logGroupName),
    onSettled: () => refreshGroup(queryClient, logGroupName),
  });
}

/** Every detector, or one group's. */
export function useAnomalyDetectors(logGroupName?: string) {
  return useQuery<AnomalyDetector[], ApiError>({
    queryKey: logGroupName
      ? logSettingsQueryKeys.groupAnomalyDetectors(logGroupName)
      : logSettingsQueryKeys.anomalyDetectors,
    queryFn: () => logSettingsApi.listAnomalyDetectors(logGroupName),
  });
}

function refreshDetectors(queryClient: QueryClient, logGroupNames: readonly string[]) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: logSettingsQueryKeys.anomalyDetectors }),
    queryClient.invalidateQueries({ queryKey: logSettingsQueryKeys.anomalies }),
    ...logGroupNames.map((name) => refreshGroup(queryClient, name)),
  ]);
}

export function useCreateAnomalyDetector() {
  const queryClient = useQueryClient();
  return useMutation<AnomalyDetector, ApiError, CreateAnomalyDetectorInput>({
    mutationFn: (input: CreateAnomalyDetectorInput) => logSettingsApi.createAnomalyDetector(input),
    onSuccess: (_detector, input) => refreshDetectors(queryClient, [input.logGroupName]),
  });
}

export function useUpdateAnomalyDetector() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { arn: string; input: AnomalyDetectorEdit }>({
    mutationFn: ({ arn, input }) => logSettingsApi.updateAnomalyDetector(arn, input),
    onSuccess: () => refreshDetectors(queryClient, []),
  });
}

export function useDeleteAnomalyDetector() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { arn: string; logGroupNames: string[] }>({
    mutationFn: ({ arn }: { arn: string; logGroupNames: string[] }) =>
      logSettingsApi.deleteAnomalyDetector(arn),
    onSettled: (_result, _error, { logGroupNames }) => refreshDetectors(queryClient, logGroupNames),
  });
}

export function useAnomalies() {
  return useQuery<Anomaly[], ApiError>({
    queryKey: logSettingsQueryKeys.anomalies,
    queryFn: logSettingsApi.listAnomalies,
  });
}

export function useContributorInsightsRules(logGroupName: string) {
  return useQuery<ContributorInsightsRule[], ApiError>({
    queryKey: logSettingsQueryKeys.contributorInsights(logGroupName),
    queryFn: () => logSettingsApi.listContributorInsightsRules(logGroupName),
  });
}

export function useContributorInsightsRule(name: string) {
  return useQuery<ContributorInsightsRule, ApiError>({
    queryKey: logSettingsQueryKeys.contributorInsightsRule(name),
    queryFn: () => logSettingsApi.getContributorInsightsRule(name),
  });
}

function refreshRules(queryClient: QueryClient, logGroupNames: readonly string[]) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['cloudwatch', 'contributor-insights'] }),
    ...logGroupNames.map((name) => refreshGroup(queryClient, name)),
  ]);
}

/**
 * Creates a rule, or changes the edited one, given as the dialog was opened with it. The groups
 * the edited rule covered are refreshed too, as a group taken out of the rule no longer lists it.
 */
export function useSaveContributorInsightsRule(edited?: ContributorInsightsRule) {
  const queryClient = useQueryClient();
  return useMutation<ContributorInsightsRule, ApiError, ContributorInsightsRuleInput>({
    mutationFn: (input: ContributorInsightsRuleInput) => {
      if (!edited) return logSettingsApi.createContributorInsightsRule(input);
      const { logGroupNames, logFormat, keys, aggregateOn, valueField, filters, enabled } = input;
      return logSettingsApi.updateContributorInsightsRule(edited.name, {
        logGroupNames,
        logFormat,
        keys,
        aggregateOn,
        valueField,
        filters,
        enabled,
        loaded: ruleSettings(edited),
      });
    },
    // Also after a failure: the rule may have changed elsewhere
    onSettled: (_rule, _error, input) =>
      refreshRules(queryClient, [...input.logGroupNames, ...(edited?.logGroupNames ?? [])]),
  });
}

export function useSetContributorInsightsRuleEnabled(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { name: string; enabled: boolean }>({
    mutationFn: ({ name, enabled }: { name: string; enabled: boolean }) =>
      logSettingsApi.setContributorInsightsRuleEnabled(name, enabled),
    onSettled: () => refreshRules(queryClient, [logGroupName]),
  });
}

export function useDeleteContributorInsightsRule(logGroupName: string) {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { name: string }>({
    mutationFn: ({ name }: { name: string }) => logSettingsApi.deleteContributorInsightsRule(name),
    onSettled: () => refreshRules(queryClient, [logGroupName]),
  });
}

/** Top contributors over the last hour in five-minute periods. */
export const REPORT_WINDOW_MS = 60 * 60 * 1000;
const REPORT_PERIOD_SECONDS = 300;

export function useContributorReport(ruleName: string | undefined) {
  return useQuery<ContributorReport, ApiError>({
    queryKey: logSettingsQueryKeys.contributorReport(ruleName ?? '', REPORT_WINDOW_MS),
    queryFn: () => {
      const endTime = Date.now();
      return logSettingsApi.getContributorReport(
        ruleName ?? '',
        endTime - REPORT_WINDOW_MS,
        endTime,
        REPORT_PERIOD_SECONDS,
      );
    },
    enabled: ruleName !== undefined,
  });
}
