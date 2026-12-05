import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import { invalidateAfterDelete } from '../security-groups/invalidate-after-delete';
import { runEach, type BatchResult } from '../security-groups/run-each';
import { elasticIpsApi } from './elastic-ips-api';
import type {
  AllocateAddressInput,
  AssociateAddressInput,
  ElasticIpSummary,
} from './elastic-ip-types';

/** An association changes the instance's and the interface's public address too. */
const ASSOCIATION_AREAS: readonly Ec2QueryArea[] = [
  'elastic-ips',
  'instances',
  'network-interfaces',
];

export const elasticIpQueryKeys = {
  list: [...ec2QueryKeys.area('elastic-ips'), 'list'] as const,
  detail: (allocationId: string) => ec2QueryKeys.resource('elastic-ips', allocationId),
};

export function useElasticIps(): UseQueryResult<ElasticIpSummary[], ApiError> {
  return useQuery<ElasticIpSummary[], ApiError>({
    queryKey: elasticIpQueryKeys.list,
    queryFn: elasticIpsApi.listAddresses,
  });
}

export function useElasticIp(allocationId: string): UseQueryResult<ElasticIpSummary, ApiError> {
  return useQuery<ElasticIpSummary, ApiError>({
    queryKey: elasticIpQueryKeys.detail(allocationId),
    queryFn: () => elasticIpsApi.getAddress(allocationId),
  });
}

export function useAllocateElasticIp(): UseMutationResult<
  { allocationId: string; publicIp: string },
  ApiError,
  AllocateAddressInput
> {
  const queryClient = useQueryClient();
  return useMutation<{ allocationId: string; publicIp: string }, ApiError, AllocateAddressInput>({
    mutationFn: elasticIpsApi.allocateAddress,
    onSuccess: () => invalidateEc2Areas(queryClient, ['elastic-ips']),
  });
}

export function useAssociateElasticIp(
  allocationId: string,
): UseMutationResult<{ associationId: string }, ApiError, AssociateAddressInput> {
  const queryClient = useQueryClient();
  return useMutation<{ associationId: string }, ApiError, AssociateAddressInput>({
    mutationFn: (input) => elasticIpsApi.associateAddress(allocationId, input),
    onSuccess: () => invalidateEc2Areas(queryClient, ASSOCIATION_AREAS),
  });
}

export function useDisassociateElasticIp(): UseMutationResult<
  void,
  ApiError,
  Pick<ElasticIpSummary, 'allocationId' | 'associationId'>
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Pick<ElasticIpSummary, 'allocationId' | 'associationId'>>({
    mutationFn: ({ allocationId, associationId }) =>
      elasticIpsApi.disassociateAddress(allocationId, associationId ?? ''),
    onSuccess: () => invalidateEc2Areas(queryClient, ASSOCIATION_AREAS),
  });
}

export function useReleaseElasticIps(): UseMutationResult<
  BatchResult<ElasticIpSummary>,
  ApiError,
  readonly ElasticIpSummary[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<ElasticIpSummary>, ApiError, readonly ElasticIpSummary[]>({
    mutationFn: (addresses) =>
      runEach(addresses, (address) => elasticIpsApi.releaseAddress(address.allocationId)),
    onSuccess: ({ succeeded }) =>
      invalidateAfterDelete(
        queryClient,
        'elastic-ips',
        succeeded.map((address) => address.allocationId),
      ),
  });
}
