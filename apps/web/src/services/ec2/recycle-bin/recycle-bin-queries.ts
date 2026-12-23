import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { RecycleBinResourceType } from '../ec2-paths';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { type RecycledResource, recycleBinApi, type RetentionRule } from './recycle-bin-api';

/** A rule is pending for a moment after it was created or changed. */
export const PENDING_POLL_INTERVAL_MS = 1000;
const PENDING_STATUS = 'pending';

const RULES_KEY = [...ec2QueryKeys.area('recycle-bin'), 'rules'] as const;

export const recycleBinQueryKeys = {
  rules: [...RULES_KEY, 'list'] as const,
  rule: (ruleId: string) => [...RULES_KEY, 'detail', ruleId] as const,
  resources: (resourceType: RecycleBinResourceType) =>
    [...ec2QueryKeys.area('recycle-bin'), 'resources', resourceType] as const,
};

/** Where a resource goes back to. */
const AREA_OF_TYPE: Record<RecycleBinResourceType, Ec2QueryArea> = {
  EBS_SNAPSHOT: 'snapshots',
  EC2_IMAGE: 'images',
  EBS_VOLUME: 'volumes',
};

function isPendingRule(rule: Pick<RetentionRule, 'status'> | undefined): boolean {
  return rule?.status === PENDING_STATUS;
}

export function useRetentionRules(): UseQueryResult<RetentionRule[], ApiError> {
  return useQuery<RetentionRule[], ApiError>({
    queryKey: recycleBinQueryKeys.rules,
    queryFn: recycleBinApi.listRules,
    refetchInterval: (query) =>
      query.state.data?.some(isPendingRule) ? PENDING_POLL_INTERVAL_MS : false,
  });
}

export function useRetentionRule(ruleId: string): UseQueryResult<RetentionRule, ApiError> {
  return useQuery<RetentionRule, ApiError>({
    queryKey: recycleBinQueryKeys.rule(ruleId),
    queryFn: () => recycleBinApi.getRule(ruleId),
    refetchInterval: (query) =>
      isPendingRule(query.state.data) ? PENDING_POLL_INTERVAL_MS : false,
  });
}

export function useRecycledResources(
  resourceType: RecycleBinResourceType,
): UseQueryResult<RecycledResource[], ApiError> {
  return useQuery<RecycledResource[], ApiError>({
    queryKey: recycleBinQueryKeys.resources(resourceType),
    queryFn: () => recycleBinApi.listResources(resourceType),
  });
}

/** Any change of a retention rule but its deletion. */
export function useRetentionRuleMutation<Variables, Result = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: RULES_KEY }),
  });
}

export function useDeleteRetentionRule(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: recycleBinApi.deleteRule,
    // Only the list: the page of the deleted rule would ask for it once more and get a 404
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recycleBinQueryKeys.rules }),
  });
}

export function useRestoreResource(): UseMutationResult<void, ApiError, RecycledResource> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, RecycledResource>({
    mutationFn: recycleBinApi.restoreResource,
    // Also after a failure: the resource can have left the bin elsewhere
    onSettled: (_result, _error, { resourceType }) =>
      invalidateEc2Areas(queryClient, ['recycle-bin', AREA_OF_TYPE[resourceType]]),
  });
}
