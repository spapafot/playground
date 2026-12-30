import {
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { wafApi } from './waf-api';
import { wafKeyText } from './waf-paths';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../components/metric-time-range';
import type {
  FirehoseDestination,
  LoggingState,
  ManagedRuleGroup,
  ManagedRuleGroupDetail,
  ProtectedResource,
  ResourceCandidate,
  RuleGroupDetail,
  RuleGroupRow,
  RuleHolderKind,
  SampledRequest,
  Scope,
  Traffic,
  WafKey,
  WafResource,
  WebAclDetail,
  WebAclRow,
} from './waf-types';

const STREAM_POLL_INTERVAL_MS = 2000;

export type WafCollection = RuleHolderKind | 'ip-sets' | 'regex-pattern-sets';

export const wafKeys = {
  all: ['waf'] as const,
  list: (collection: WafCollection) => ['waf', collection, 'list'] as const,
  /** Prefix of everything about one resource. */
  detail: (collection: WafCollection, key: WafKey) =>
    ['waf', collection, 'detail', wafKeyText(key)] as const,
  capacities: (kind: RuleHolderKind, key: WafKey) =>
    [...wafKeys.detail(kind, key), 'capacities'] as const,
  resources: (key: WafKey) => [...wafKeys.detail('web-acls', key), 'resources'] as const,
  logging: (key: WafKey) => [...wafKeys.detail('web-acls', key), 'logging'] as const,
  candidates: (scope: Scope) => ['waf', 'candidates', scope] as const,
  /** Not below "waf": AWS's groups don't change with the resources of the user. */
  managedRuleGroups: (scope: Scope) => ['waf-managed-rule-groups', scope] as const,
};

export function useWebAcls(): UseQueryResult<WebAclRow[], ApiError> {
  return useQuery<WebAclRow[], ApiError>({
    queryKey: wafKeys.list('web-acls'),
    queryFn: wafApi.listWebAcls,
  });
}

export function useWebAcl(key: WafKey): UseQueryResult<WebAclDetail, ApiError> {
  return useQuery<WebAclDetail, ApiError>({
    queryKey: wafKeys.detail('web-acls', key),
    queryFn: () => wafApi.getWebAcl(key),
  });
}

export function useRuleGroups(): UseQueryResult<RuleGroupRow[], ApiError> {
  return useQuery<RuleGroupRow[], ApiError>({
    queryKey: wafKeys.list('rule-groups'),
    queryFn: wafApi.listRuleGroups,
  });
}

export function useRuleGroup(key: WafKey): UseQueryResult<RuleGroupDetail, ApiError> {
  return useQuery<RuleGroupDetail, ApiError>({
    queryKey: wafKeys.detail('rule-groups', key),
    queryFn: () => wafApi.getRuleGroup(key),
  });
}

/** The web ACL or rule group whose rules a panel shows. */
export function useRuleHolder(
  kind: RuleHolderKind,
  key: WafKey,
): UseQueryResult<RuleGroupDetail, ApiError> {
  return useQuery<RuleGroupDetail, ApiError>({
    queryKey: wafKeys.detail(kind, key),
    queryFn: () => (kind === 'web-acls' ? wafApi.getWebAcl(key) : wafApi.getRuleGroup(key)),
  });
}

export function useRuleCapacities(
  kind: RuleHolderKind,
  key: WafKey,
): UseQueryResult<Record<string, number | null>, ApiError> {
  return useQuery<Record<string, number | null>, ApiError>({
    queryKey: wafKeys.capacities(kind, key),
    queryFn: () => wafApi.listRuleCapacities(kind, key),
  });
}

export function useProtectedResources(key: WafKey): UseQueryResult<ProtectedResource[], ApiError> {
  return useQuery<ProtectedResource[], ApiError>({
    queryKey: wafKeys.resources(key),
    queryFn: () => wafApi.listProtectedResources(key),
  });
}

export function useResourceCandidates(
  scope: Scope,
  isEnabled = true,
): UseQueryResult<ResourceCandidate[], ApiError> {
  return useQuery<ResourceCandidate[], ApiError>({
    queryKey: wafKeys.candidates(scope),
    queryFn: () => wafApi.listResourceCandidates(scope),
    enabled: isEnabled,
  });
}

export function useLogging(key: WafKey): UseQueryResult<LoggingState, ApiError> {
  return useQuery<LoggingState, ApiError>({
    queryKey: wafKeys.logging(key),
    queryFn: () => wafApi.getLogging(key),
  });
}

/** Reads the list again while a stream is being created or deleted. */
export function useFirehoseDestinations(): UseQueryResult<FirehoseDestination[], ApiError> {
  return useQuery<FirehoseDestination[], ApiError>({
    queryKey: ['waf', 'firehose-destinations'],
    queryFn: wafApi.listFirehoseDestinations,
    refetchInterval: ({ state }) =>
      state.data?.some(({ status }) => status === 'CREATING' || status === 'DELETING')
        ? STREAM_POLL_INTERVAL_MS
        : false,
  });
}

export interface TrafficInWindow extends Traffic {
  window: MetricTimeWindow;
}

/** The counts over a range that ends when the query runs. */
export function useTraffic(
  key: WafKey,
  range: MetricTimeRangeId,
): UseQueryResult<TrafficInWindow, ApiError> {
  return useQuery<TrafficInWindow, ApiError>({
    queryKey: [...wafKeys.detail('web-acls', key), 'traffic', range],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, ...(await wafApi.getTraffic(key, window)) };
    },
  });
}

export function useSampledRequests(key: WafKey): UseQueryResult<SampledRequest[], ApiError> {
  return useQuery<SampledRequest[], ApiError>({
    queryKey: [...wafKeys.detail('web-acls', key), 'sampled-requests'],
    queryFn: () => wafApi.listSampledRequests(key),
  });
}

export function useManagedRuleGroups(scope: Scope): UseQueryResult<ManagedRuleGroup[], ApiError> {
  return useQuery<ManagedRuleGroup[], ApiError>({
    queryKey: wafKeys.managedRuleGroups(scope),
    queryFn: () => wafApi.listManagedRuleGroups(scope),
  });
}

export function useManagedRuleGroup(
  scope: Scope,
  group: { vendorName: string; name: string; version?: string },
): UseQueryResult<ManagedRuleGroupDetail, ApiError> {
  return useQuery<ManagedRuleGroupDetail, ApiError>({
    queryKey: [
      ...wafKeys.managedRuleGroups(scope),
      group.vendorName,
      group.name,
      group.version ?? null,
    ],
    queryFn: () => wafApi.getManagedRuleGroup(scope, group),
  });
}

export function useIpSets(): UseQueryResult<WafResource[], ApiError> {
  return useQuery<WafResource[], ApiError>({
    queryKey: wafKeys.list('ip-sets'),
    queryFn: wafApi.listIpSets,
  });
}

export function useRegexPatternSets(): UseQueryResult<WafResource[], ApiError> {
  return useQuery<WafResource[], ApiError>({
    queryKey: wafKeys.list('regex-pattern-sets'),
    queryFn: wafApi.listRegexPatternSets,
  });
}

/**
 * A create or a save. WAF's resources refer to each other, so all of them are read again, also
 * after a failure: the form then offers to save over the new state.
 */
export function useWafSave<Variables, Result = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: async () => {
      await Promise.all(
        [wafKeys.all, queryKeys.services].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

const DELETE_FUNCTIONS: Readonly<Record<WafCollection, (key: WafKey) => Promise<void>>> = {
  'web-acls': wafApi.deleteWebAcl,
  'rule-groups': wafApi.deleteRuleGroup,
  'ip-sets': wafApi.deleteIpSet,
  'regex-pattern-sets': wafApi.deleteRegexPatternSet,
};

export function useDeleteWafResource(
  collection: WafCollection,
): UseMutationResult<void, ApiError, WafKey> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, WafKey>({
    mutationFn: DELETE_FUNCTIONS[collection],
    onSuccess: async (_result, key) => {
      const refreshedKeys: QueryKey[] = [wafKeys.all, queryKeys.services];
      await refreshAfterDelete(queryClient, wafKeys.detail(collection, key), refreshedKeys);
    },
  });
}
