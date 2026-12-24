import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { invalidateAfterDelete } from './invalidate-after-delete';
import { runEach, type BatchResult } from './run-each';
import { securityGroupsApi } from './security-groups-api';
import type {
  CreateSecurityGroupInput,
  GroupRule,
  PrefixListSummary,
  RelatedResource,
  RuleChanges,
  RuleDirection,
  RulesEdit,
  SecurityGroupDetail,
  SecurityGroupSummary,
  StaleRule,
  VpcAssociation,
} from './security-group-types';

/** An association takes about a second to change its state. */
const ASSOCIATION_POLL_MS = 1500;
const CHANGING_STATES: ReadonlySet<string | null> = new Set(['associating', 'disassociating']);

const AREA_KEY = ec2QueryKeys.area('security-groups');

export const securityGroupQueryKeys = {
  list: [...AREA_KEY, 'list'] as const,
  detail: (groupId: string) => ec2QueryKeys.resource('security-groups', groupId),
  prefixLists: [...AREA_KEY, 'prefix-lists'] as const,
  vpcAssociations: (groupId: string) =>
    [...ec2QueryKeys.resource('security-groups', groupId), 'vpc-associations'] as const,
  relatedResources: (groupId: string) =>
    [...ec2QueryKeys.resource('security-groups', groupId), 'related-resources'] as const,
  staleRules: (vpcId: string) => [...AREA_KEY, 'stale-rules', vpcId] as const,
};

export function useSecurityGroups(): UseQueryResult<SecurityGroupSummary[], ApiError> {
  return useQuery<SecurityGroupSummary[], ApiError>({
    queryKey: securityGroupQueryKeys.list,
    queryFn: securityGroupsApi.listSecurityGroups,
  });
}

export function useSecurityGroup(
  groupId: string | undefined,
): UseQueryResult<SecurityGroupDetail, ApiError> {
  return useQuery<SecurityGroupDetail, ApiError>({
    queryKey: securityGroupQueryKeys.detail(groupId ?? ''),
    queryFn: () => securityGroupsApi.getSecurityGroup(groupId ?? ''),
    enabled: Boolean(groupId),
  });
}

/** The managed prefix lists a rule can use as its source; they never change. */
export function usePrefixLists(): UseQueryResult<PrefixListSummary[], ApiError> {
  return useQuery<PrefixListSummary[], ApiError>({
    queryKey: securityGroupQueryKeys.prefixLists,
    queryFn: securityGroupsApi.listPrefixLists,
    staleTime: Infinity,
  });
}

/** The rules of every group, read when they are exported. */
export function useListRules(): UseMutationResult<GroupRule[], ApiError, void> {
  return useMutation<GroupRule[], ApiError, void>({ mutationFn: securityGroupsApi.listRules });
}

export function useCreateSecurityGroup(): UseMutationResult<
  { groupId: string },
  ApiError,
  CreateSecurityGroupInput
> {
  const queryClient = useQueryClient();
  return useMutation<{ groupId: string }, ApiError, CreateSecurityGroupInput>({
    mutationFn: securityGroupsApi.createSecurityGroup,
    onSuccess: () => invalidateEc2Areas(queryClient, ['security-groups']),
  });
}

export function useSaveRules(
  groupId: string,
  direction: RuleDirection,
): UseMutationResult<void, ApiError, RulesEdit> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, RulesEdit>({
    mutationFn: (edit) => securityGroupsApi.saveRules(groupId, direction, edit),
    // A failed save may have applied part of the changes, so refresh either way
    onSettled: () => invalidateEc2Areas(queryClient, ['security-groups']),
  });
}

/** "Preview changes": a mutation because it reads the rules as they are at that moment. */
export function usePreviewRules(
  groupId: string,
  direction: RuleDirection,
): UseMutationResult<RuleChanges, ApiError, RulesEdit> {
  const queryClient = useQueryClient();
  return useMutation<RuleChanges, ApiError, RulesEdit>({
    mutationFn: (edit) => securityGroupsApi.previewRules(groupId, direction, edit),
    // The rules may have changed elsewhere; the page has to show them when it opens again
    onError: () => invalidateEc2Areas(queryClient, ['security-groups']),
  });
}

/** The other VPCs that can use the group, read again while one of them is still changing. */
export function useVpcAssociations(groupId: string): UseQueryResult<VpcAssociation[], ApiError> {
  return useQuery<VpcAssociation[], ApiError>({
    queryKey: securityGroupQueryKeys.vpcAssociations(groupId),
    queryFn: () => securityGroupsApi.listVpcAssociations(groupId),
    refetchInterval: ({ state }) =>
      state.data?.some((association) => CHANGING_STATES.has(association.state))
        ? ASSOCIATION_POLL_MS
        : false,
  });
}

export function useChangeVpcAssociation(
  groupId: string,
  change: 'associate' | 'disassociate',
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (vpcId) =>
      change === 'associate'
        ? securityGroupsApi.associateVpc(groupId, vpcId)
        : securityGroupsApi.disassociateVpc(groupId, vpcId),
    onSuccess: () => invalidateEc2Areas(queryClient, ['security-groups']),
  });
}

export function useRelatedResources(groupId: string): UseQueryResult<RelatedResource[], ApiError> {
  return useQuery<RelatedResource[], ApiError>({
    queryKey: securityGroupQueryKeys.relatedResources(groupId),
    queryFn: () => securityGroupsApi.listRelatedResources(groupId),
  });
}

export function useStaleRules(vpcId: string | null): UseQueryResult<StaleRule[], ApiError> {
  return useQuery<StaleRule[], ApiError>({
    queryKey: securityGroupQueryKeys.staleRules(vpcId ?? ''),
    queryFn: () => securityGroupsApi.listStaleRules(vpcId ?? ''),
    enabled: Boolean(vpcId),
  });
}

/** The rules that one request can revoke: those of one direction of one group. */
interface RuleBatch {
  groupId: string;
  direction: RuleDirection;
  ruleIds: string[];
}

function toRuleBatches(rules: readonly StaleRule[]): RuleBatch[] {
  const batches = new Map<string, RuleBatch>();
  for (const { groupId, direction, ruleId } of rules) {
    const key = `${groupId} ${direction}`;
    const batch = batches.get(key) ?? { groupId, direction, ruleIds: [] };
    batches.set(key, { ...batch, ruleIds: [...batch.ruleIds, ruleId] });
  }
  return [...batches.values()];
}

/** Deletes stale rules group by group; one that fails doesn't stop the others. */
export function useDeleteStaleRules(): UseMutationResult<
  BatchResult<RuleBatch>,
  ApiError,
  readonly StaleRule[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<RuleBatch>, ApiError, readonly StaleRule[]>({
    mutationFn: (rules) =>
      runEach(toRuleBatches(rules), ({ groupId, direction, ruleIds }) =>
        securityGroupsApi.revokeRules(groupId, direction, ruleIds),
      ),
    onSuccess: () => invalidateEc2Areas(queryClient, ['security-groups']),
  });
}

export function useDeleteSecurityGroups(): UseMutationResult<
  BatchResult<string>,
  ApiError,
  string[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<string>, ApiError, string[]>({
    mutationFn: (groupIds) => runEach(groupIds, securityGroupsApi.deleteSecurityGroup),
    // 'network' holds the security group pickers
    onSuccess: ({ succeeded }) =>
      invalidateAfterDelete(queryClient, 'security-groups', succeeded, ['network']),
  });
}
