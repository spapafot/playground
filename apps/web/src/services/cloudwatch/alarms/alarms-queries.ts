import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import type { TagsChange } from '../components/ManageTagsModal';
import { alarmsApi } from './alarms-api';
import type {
  AlarmContributor,
  AlarmEdit,
  AlarmHistoryEntry,
  AlarmSummary,
  CompositeAlarmSettings,
  CreateAlarmInput,
  CreateCompositeAlarmInput,
  CreateLogAlarmInput,
  CreateQueryAlarmInput,
  LogAlarmSettings,
  QueryAlarmEdit,
  CreateMuteRuleInput,
  MetricAlarmEdit,
  MutedAlarm,
  MuteRuleDetail,
  MuteRuleSettings,
  MuteRuleSummary,
  ScalingPolicyOption,
  SnsTopicOption,
} from './alarms-types';

/**
 * Alarms change state on their own (the emulator evaluates them every few hundred
 * milliseconds), so the list behind the side nav counters is refreshed on an interval.
 */
const ALARMS_REFRESH_INTERVAL_MS = 10_000;

export const alarmsQueryKeys = {
  alarms: ['cloudwatch', 'alarms'] as const,
  alarm: (name: string) => ['cloudwatch', 'alarms', name] as const,
  history: (name: string) => ['cloudwatch', 'alarms', name, 'history'] as const,
  tags: (name: string) => ['cloudwatch', 'alarms', name, 'tags'] as const,
  children: (name: string) => ['cloudwatch', 'alarms', name, 'children'] as const,
  parents: (name: string) => ['cloudwatch', 'alarms', name, 'parents'] as const,
  contributors: (name: string) => ['cloudwatch', 'alarms', name, 'contributors'] as const,
  snsTopics: ['cloudwatch', 'sns-topics'] as const,
  scalingPolicies: ['cloudwatch', 'alarm-scaling-policies'] as const,
  muteRules: ['cloudwatch', 'alarm-mute-rules'] as const,
  muteRule: (name: string) => ['cloudwatch', 'alarm-mute-rules', name] as const,
  mutedAlarms: ['cloudwatch', 'muted-alarms'] as const,
};

export interface AlarmBatchResult {
  succeededNames: string[];
  failures: { name: string; error: ApiError }[];
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Runs the action for each alarm in turn and reports which ones failed instead of stopping. */
async function runForEach(
  names: readonly string[],
  action: (name: string) => Promise<void>,
): Promise<AlarmBatchResult> {
  const result: AlarmBatchResult = { succeededNames: [], failures: [] };
  for (const name of names) {
    try {
      await action(name);
      result.succeededNames.push(name);
    } catch (error) {
      result.failures.push({ name, error: toApiError(error) });
    }
  }
  return result;
}

/**
 * Deletes in passes: an alarm that a composite alarm's rule uses can't be deleted before that
 * composite alarm, so the failures of a pass are tried again while the pass deleted something.
 */
async function deleteInDependencyOrder(names: readonly string[]): Promise<AlarmBatchResult> {
  const succeededNames: string[] = [];
  let remaining = [...names];
  let result = await runForEach(remaining, alarmsApi.deleteAlarm);
  succeededNames.push(...result.succeededNames);
  while (result.succeededNames.length > 0 && result.failures.length > 0) {
    remaining = result.failures.map((failure) => failure.name);
    result = await runForEach(remaining, alarmsApi.deleteAlarm);
    succeededNames.push(...result.succeededNames);
  }
  const deleted = new Set(succeededNames);
  return {
    succeededNames: names.filter((name) => deleted.has(name)),
    failures: result.failures,
  };
}

async function invalidateAlarms(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.alarms });
}

export function useAlarms(): UseQueryResult<AlarmSummary[], ApiError> {
  return useQuery<AlarmSummary[], ApiError>({
    queryKey: alarmsQueryKeys.alarms,
    queryFn: alarmsApi.listAlarms,
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

export function useAlarm(name: string): UseQueryResult<AlarmSummary, ApiError> {
  return useQuery<AlarmSummary, ApiError>({
    queryKey: alarmsQueryKeys.alarm(name),
    queryFn: () => alarmsApi.getAlarm(name),
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

export function useAlarmHistory(name: string): UseQueryResult<AlarmHistoryEntry[], ApiError> {
  return useQuery<AlarmHistoryEntry[], ApiError>({
    queryKey: alarmsQueryKeys.history(name),
    queryFn: () => alarmsApi.getAlarmHistory(name),
  });
}

export function useSnsTopics(): UseQueryResult<SnsTopicOption[], ApiError> {
  return useQuery<SnsTopicOption[], ApiError>({
    queryKey: alarmsQueryKeys.snsTopics,
    queryFn: alarmsApi.listSnsTopics,
  });
}

export function useCreateAlarm(): UseMutationResult<AlarmSummary, ApiError, CreateAlarmInput> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, CreateAlarmInput>({
    mutationFn: alarmsApi.createAlarm,
    onSuccess: async () => {
      await Promise.all([
        invalidateAlarms(queryClient),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeleteAlarms(): UseMutationResult<AlarmBatchResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<AlarmBatchResult, ApiError, string[]>({
    mutationFn: deleteInDependencyOrder,
    // Only the list is refreshed: the deleted alarm's own page re-renders once before it
    // navigates away, and a removed or invalidated alarm query would refetch into a 404 there
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.alarms, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export interface ActionsEnabledChange {
  names: string[];
  enabled: boolean;
}

export function useSetAlarmActionsEnabled(): UseMutationResult<
  AlarmBatchResult,
  ApiError,
  ActionsEnabledChange
> {
  const queryClient = useQueryClient();
  return useMutation<AlarmBatchResult, ApiError, ActionsEnabledChange>({
    mutationFn: ({ names, enabled }) =>
      runForEach(names, (name) => alarmsApi.setActionsEnabled(name, enabled)),
    onSettled: () => invalidateAlarms(queryClient),
  });
}

async function invalidateAfterSave(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    invalidateAlarms(queryClient),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useUpdateAlarm(
  name: string,
): UseMutationResult<AlarmSummary, ApiError, MetricAlarmEdit> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, MetricAlarmEdit>({
    mutationFn: (edit) => alarmsApi.updateAlarm(name, edit),
    // Also after a failure: the alarm may have changed elsewhere
    onSettled: () => invalidateAfterSave(queryClient),
  });
}

export function useCreateLogAlarm(): UseMutationResult<
  AlarmSummary,
  ApiError,
  CreateLogAlarmInput
> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, CreateLogAlarmInput>({
    mutationFn: alarmsApi.createLogAlarm,
    onSuccess: () => invalidateAfterSave(queryClient),
  });
}

export function useUpdateLogAlarm(
  name: string,
): UseMutationResult<AlarmSummary, ApiError, AlarmEdit<LogAlarmSettings>> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, AlarmEdit<LogAlarmSettings>>({
    mutationFn: (edit) => alarmsApi.updateLogAlarm(name, edit),
    onSettled: () => invalidateAfterSave(queryClient),
  });
}

export function useCreateQueryAlarm(): UseMutationResult<
  AlarmSummary,
  ApiError,
  CreateQueryAlarmInput
> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, CreateQueryAlarmInput>({
    mutationFn: alarmsApi.createQueryAlarm,
    onSuccess: () => invalidateAfterSave(queryClient),
  });
}

export function useUpdateQueryAlarm(
  name: string,
): UseMutationResult<AlarmSummary, ApiError, QueryAlarmEdit> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, QueryAlarmEdit>({
    mutationFn: (edit) => alarmsApi.updateQueryAlarm(name, edit),
    onSettled: () => invalidateAfterSave(queryClient),
  });
}

/** The groups of a GROUP BY query alarm that are in ALARM; they change with each evaluation. */
export function useAlarmContributors(name: string): UseQueryResult<AlarmContributor[], ApiError> {
  return useQuery<AlarmContributor[], ApiError>({
    queryKey: alarmsQueryKeys.contributors(name),
    queryFn: () => alarmsApi.getContributors(name),
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

/** The composite alarms whose rules use the alarm. */
export function useParentAlarms(name: string): UseQueryResult<AlarmSummary[], ApiError> {
  return useQuery<AlarmSummary[], ApiError>({
    queryKey: alarmsQueryKeys.parents(name),
    queryFn: () => alarmsApi.getParentAlarms(name),
  });
}

export function useCreateCompositeAlarm(): UseMutationResult<
  AlarmSummary,
  ApiError,
  CreateCompositeAlarmInput
> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, CreateCompositeAlarmInput>({
    mutationFn: alarmsApi.createCompositeAlarm,
    onSuccess: () => invalidateAfterSave(queryClient),
  });
}

export function useUpdateCompositeAlarm(
  name: string,
): UseMutationResult<AlarmSummary, ApiError, AlarmEdit<CompositeAlarmSettings>> {
  const queryClient = useQueryClient();
  return useMutation<AlarmSummary, ApiError, AlarmEdit<CompositeAlarmSettings>>({
    mutationFn: (edit) => alarmsApi.updateCompositeAlarm(name, edit),
    onSettled: () => invalidateAfterSave(queryClient),
  });
}

export function useAlarmTags(name: string): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: alarmsQueryKeys.tags(name),
    queryFn: () => alarmsApi.getAlarmTags(name),
  });
}

export function useSetAlarmTags(name: string): UseMutationResult<void, ApiError, TagsChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagsChange>({
    mutationFn: (change) => alarmsApi.setAlarmTags(name, change),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.tags(name) }),
  });
}

export function useChildAlarms(
  name: string,
  enabled: boolean,
): UseQueryResult<AlarmSummary[], ApiError> {
  return useQuery<AlarmSummary[], ApiError>({
    queryKey: alarmsQueryKeys.children(name),
    queryFn: () => alarmsApi.getChildAlarms(name),
    enabled,
  });
}

export function useScalingPolicies(
  enabled = true,
): UseQueryResult<ScalingPolicyOption[], ApiError> {
  return useQuery<ScalingPolicyOption[], ApiError>({
    queryKey: alarmsQueryKeys.scalingPolicies,
    queryFn: alarmsApi.listScalingPolicies,
    enabled,
  });
}

export function useMuteRules(): UseQueryResult<MuteRuleSummary[], ApiError> {
  return useQuery<MuteRuleSummary[], ApiError>({
    queryKey: alarmsQueryKeys.muteRules,
    queryFn: alarmsApi.listMuteRules,
    // A rule turns active and expired on its schedule, as alarms change state
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

export function useMuteRule(name: string): UseQueryResult<MuteRuleDetail, ApiError> {
  return useQuery<MuteRuleDetail, ApiError>({
    queryKey: alarmsQueryKeys.muteRule(name),
    queryFn: () => alarmsApi.getMuteRule(name),
  });
}

export function useMutedAlarms(): UseQueryResult<MutedAlarm[], ApiError> {
  return useQuery<MutedAlarm[], ApiError>({
    queryKey: alarmsQueryKeys.mutedAlarms,
    queryFn: alarmsApi.listMutedAlarms,
    refetchInterval: ALARMS_REFRESH_INTERVAL_MS,
  });
}

async function invalidateMuteRules(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.muteRules, exact: true }),
    queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.mutedAlarms }),
  ]);
}

export function useCreateMuteRule(): UseMutationResult<
  MuteRuleDetail,
  ApiError,
  CreateMuteRuleInput
> {
  const queryClient = useQueryClient();
  return useMutation<MuteRuleDetail, ApiError, CreateMuteRuleInput>({
    mutationFn: alarmsApi.createMuteRule,
    onSuccess: () => invalidateMuteRules(queryClient),
  });
}

export function useUpdateMuteRule(
  name: string,
): UseMutationResult<MuteRuleDetail, ApiError, AlarmEdit<MuteRuleSettings>> {
  const queryClient = useQueryClient();
  return useMutation<MuteRuleDetail, ApiError, AlarmEdit<MuteRuleSettings>>({
    mutationFn: (edit) => alarmsApi.updateMuteRule(name, edit),
    // Also after a failure: the rule may have changed elsewhere
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: alarmsQueryKeys.muteRule(name) }),
        invalidateMuteRules(queryClient),
      ]);
    },
  });
}

export function useDeleteMuteRule(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: alarmsApi.deleteMuteRule,
    // As for alarms, the deleted rule's own page is not refetched into a 404 before it leaves
    onSettled: () => invalidateMuteRules(queryClient),
  });
}
