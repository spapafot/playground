import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { cloudFrontApi } from './cloudfront-api';
import type {
  BucketAccess,
  CreateDistributionInput,
  Distribution,
  DistributionDetail,
  Edit,
  Invalidation,
  InvalidationSummary,
  OriginAccessControl,
  OriginAccessControlDetail,
  OriginAccessControlSettings,
  OriginOption,
  OriginOptionKind,
  PolicyKind,
  PolicyOptions,
} from './cloudfront-types';

const IN_PROGRESS = 'InProgress';
const CHANGING_POLL_MS = 1500;

export const cloudFrontKeys = {
  distributions: ['cloudfront', 'distributions'] as const,
  distributionList: ['cloudfront', 'distributions', 'list'] as const,
  distribution: (id: string) => ['cloudfront', 'distributions', 'detail', id] as const,
  bucketAccess: (id: string, originId: string) =>
    ['cloudfront', 'distributions', 'detail', id, 'bucket-access', originId] as const,
  invalidations: (id: string) =>
    ['cloudfront', 'distributions', 'detail', id, 'invalidations'] as const,
  invalidation: (id: string, invalidationId: string) =>
    ['cloudfront', 'distributions', 'detail', id, 'invalidations', invalidationId] as const,
  accessControls: ['cloudfront', 'access-controls'] as const,
  accessControl: (id: string) => ['cloudfront', 'access-controls', 'detail', id] as const,
  functions: ['cloudfront', 'functions'] as const,
  functionList: ['cloudfront', 'functions', 'list'] as const,
  function: (name: string) => ['cloudfront', 'functions', 'detail', name] as const,
  publicKeys: ['cloudfront', 'public-keys'] as const,
  publicKeyList: ['cloudfront', 'public-keys', 'list'] as const,
  publicKey: (id: string) => ['cloudfront', 'public-keys', 'detail', id] as const,
  keyGroups: ['cloudfront', 'key-groups'] as const,
  keyGroupList: ['cloudfront', 'key-groups', 'list'] as const,
  keyGroup: (id: string) => ['cloudfront', 'key-groups', 'detail', id] as const,
  policyOptions: ['cloudfront', 'policy-options'] as const,
  policies: ['cloudfront', 'policies'] as const,
  policyList: (kind: PolicyKind) => ['cloudfront', 'policies', kind, 'list'] as const,
  policy: (kind: PolicyKind, id: string) => ['cloudfront', 'policies', kind, 'detail', id] as const,
  originOptions: (kind: OriginOptionKind) => ['cloudfront', 'origin-options', kind] as const,
};

/** The resources that say which distributions use them, and the count on the dashboard. */
const DISTRIBUTION_USE_KEYS: readonly QueryKey[] = [
  cloudFrontKeys.accessControls,
  cloudFrontKeys.policies,
  cloudFrontKeys.functions,
  cloudFrontKeys.keyGroups,
  queryKeys.services,
];

/** Everything that a change of a distribution can change. */
export const DISTRIBUTION_CHANGE_KEYS: readonly QueryKey[] = [
  cloudFrontKeys.distributions,
  ...DISTRIBUTION_USE_KEYS,
];

async function invalidateAll(
  queryClient: QueryClient,
  changedKeys: readonly QueryKey[],
): Promise<void> {
  await Promise.all(changedKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useDistributions(): UseQueryResult<Distribution[], ApiError> {
  return useQuery<Distribution[], ApiError>({
    queryKey: cloudFrontKeys.distributionList,
    queryFn: cloudFrontApi.listDistributions,
    refetchInterval: ({ state }) =>
      state.data?.some((distribution) => distribution.status === IN_PROGRESS) && CHANGING_POLL_MS,
  });
}

export function useDistribution(id: string): UseQueryResult<DistributionDetail, ApiError> {
  return useQuery<DistributionDetail, ApiError>({
    queryKey: cloudFrontKeys.distribution(id),
    queryFn: () => cloudFrontApi.getDistribution(id),
    enabled: id !== '',
    refetchInterval: ({ state }) => state.data?.status === IN_PROGRESS && CHANGING_POLL_MS,
  });
}

export function useCreateDistribution(): UseMutationResult<
  { id: string },
  ApiError,
  CreateDistributionInput
> {
  const queryClient = useQueryClient();
  return useMutation<{ id: string }, ApiError, CreateDistributionInput>({
    mutationFn: cloudFrontApi.createDistribution,
    // Also after a failure: a part that couldn't be taken back is there. A new web ACL can be one
    onSettled: () => invalidateAll(queryClient, [...DISTRIBUTION_CHANGE_KEYS, ['waf']]),
  });
}

/** A change by the given call of the API, after which the queries of `changedKeys` are read again. */
export function useCloudFrontChange<Variables>(
  change: (variables: Variables) => Promise<unknown>,
  changedKeys: readonly QueryKey[],
): UseMutationResult<void, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Variables>({
    mutationFn: async (variables) => {
      await change(variables);
    },
    // Also after a failure: the form then offers to save over the new state
    onSettled: () => invalidateAll(queryClient, changedKeys),
  });
}

/** A change of one distribution, or of one of its parts. */
export function useDistributionChange<Variables>(
  change: (variables: Variables) => Promise<unknown>,
): UseMutationResult<void, ApiError, Variables> {
  return useCloudFrontChange(change, DISTRIBUTION_CHANGE_KEYS);
}

export function useDeleteDistribution(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: cloudFrontApi.deleteDistribution,
    onSuccess: (_result, id) =>
      refreshAfterDelete(queryClient, cloudFrontKeys.distribution(id), [
        ...DISTRIBUTION_CHANGE_KEYS,
      ]),
    // It can be gone in spite of the error. Its own page is left as it is: "not found" there would
    // take the place of the dialog that says what went wrong.
    onError: () =>
      invalidateAll(queryClient, [cloudFrontKeys.distributionList, ...DISTRIBUTION_USE_KEYS]),
  });
}

export function useBucketAccess(
  id: string,
  originId: string,
): UseQueryResult<BucketAccess, ApiError> {
  return useQuery<BucketAccess, ApiError>({
    queryKey: cloudFrontKeys.bucketAccess(id, originId),
    queryFn: () => cloudFrontApi.getBucketAccess(id, originId),
  });
}

export function useInvalidations(id: string): UseQueryResult<InvalidationSummary[], ApiError> {
  return useQuery<InvalidationSummary[], ApiError>({
    queryKey: cloudFrontKeys.invalidations(id),
    queryFn: () => cloudFrontApi.listInvalidations(id),
    refetchInterval: ({ state }) =>
      state.data?.some((invalidation) => invalidation.status === IN_PROGRESS) && CHANGING_POLL_MS,
  });
}

/** Without an ID it reads nothing, for a form that copies no invalidation. */
export function useInvalidation(
  id: string,
  invalidationId: string,
): UseQueryResult<Invalidation, ApiError> {
  return useQuery<Invalidation, ApiError>({
    queryKey: cloudFrontKeys.invalidation(id, invalidationId),
    queryFn: () => cloudFrontApi.getInvalidation(id, invalidationId),
    enabled: invalidationId !== '',
    refetchInterval: ({ state }) => state.data?.status === IN_PROGRESS && CHANGING_POLL_MS,
  });
}

export function useCreateInvalidation(
  id: string,
): UseMutationResult<Invalidation, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<Invalidation, ApiError, string[]>({
    mutationFn: (paths) => cloudFrontApi.createInvalidation(id, paths),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cloudFrontKeys.invalidations(id) }),
  });
}

export function useAccessControls(): UseQueryResult<OriginAccessControl[], ApiError> {
  return useQuery<OriginAccessControl[], ApiError>({
    queryKey: cloudFrontKeys.accessControls,
    queryFn: cloudFrontApi.listAccessControls,
  });
}

export function useAccessControl(id: string): UseQueryResult<OriginAccessControlDetail, ApiError> {
  return useQuery<OriginAccessControlDetail, ApiError>({
    queryKey: cloudFrontKeys.accessControl(id),
    queryFn: () => cloudFrontApi.getAccessControl(id),
  });
}

export function useCreateAccessControl(): UseMutationResult<
  { id: string },
  ApiError,
  OriginAccessControlSettings
> {
  const queryClient = useQueryClient();
  return useMutation<{ id: string }, ApiError, OriginAccessControlSettings>({
    mutationFn: cloudFrontApi.createAccessControl,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cloudFrontKeys.accessControls }),
  });
}

export function useUpdateAccessControl(
  id: string,
): UseMutationResult<void, ApiError, Edit<OriginAccessControlSettings>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Edit<OriginAccessControlSettings>>({
    mutationFn: (edit) => cloudFrontApi.updateAccessControl(id, edit),
    // Also after a failure: the form then offers to save over the new state
    onSettled: () => queryClient.invalidateQueries({ queryKey: cloudFrontKeys.accessControls }),
  });
}

export function useDeleteAccessControl(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: cloudFrontApi.deleteAccessControl,
    onSuccess: (_result, id) =>
      refreshAfterDelete(queryClient, cloudFrontKeys.accessControl(id), [
        cloudFrontKeys.accessControls,
      ]),
  });
}

export function usePolicyOptions(): UseQueryResult<PolicyOptions, ApiError> {
  return useQuery<PolicyOptions, ApiError>({
    queryKey: cloudFrontKeys.policyOptions,
    queryFn: cloudFrontApi.getPolicyOptions,
  });
}

export function useOriginOptions(
  kind: OriginOptionKind,
  isEnabled: boolean,
): UseQueryResult<OriginOption[], ApiError> {
  return useQuery<OriginOption[], ApiError>({
    queryKey: cloudFrontKeys.originOptions(kind),
    queryFn: () => cloudFrontApi.listOriginOptions(kind),
    enabled: isEnabled,
  });
}
