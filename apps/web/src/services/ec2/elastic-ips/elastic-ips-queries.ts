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

/** How often to look again while a reverse DNS change is being applied. */
const REVERSE_DNS_POLL_INTERVAL_MS = 2000;

function pollInterval(addresses: readonly ElasticIpSummary[]): number | false {
  return addresses.some((address) => address.reverseDnsUpdateStatus === 'PENDING')
    ? REVERSE_DNS_POLL_INTERVAL_MS
    : false;
}

export const elasticIpQueryKeys = {
  list: [...ec2QueryKeys.area('elastic-ips'), 'list'] as const,
  detail: (allocationId: string) => ec2QueryKeys.resource('elastic-ips', allocationId),
};

export function useElasticIps(): UseQueryResult<ElasticIpSummary[], ApiError> {
  return useQuery<ElasticIpSummary[], ApiError>({
    queryKey: elasticIpQueryKeys.list,
    queryFn: elasticIpsApi.listAddresses,
    refetchInterval: ({ state }) => pollInterval(state.data ?? []),
  });
}

export function useElasticIp(allocationId: string): UseQueryResult<ElasticIpSummary, ApiError> {
  return useQuery<ElasticIpSummary, ApiError>({
    queryKey: elasticIpQueryKeys.detail(allocationId),
    queryFn: () => elasticIpsApi.getAddress(allocationId),
    refetchInterval: ({ state }) => pollInterval(state.data ? [state.data] : []),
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

/** Null removes the reverse DNS record. */
export function useUpdateReverseDns(
  allocationId: string,
): UseMutationResult<void, ApiError, string | null> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string | null>({
    mutationFn: (domainName) => elasticIpsApi.updateReverseDns(allocationId, domainName),
    onSuccess: () => invalidateEc2Areas(queryClient, ['elastic-ips']),
  });
}

/** The account each address is offered to. */
export interface TransferOffer {
  address: ElasticIpSummary;
  accountId: string;
}

export function useEnableTransfers(): UseMutationResult<
  BatchResult<TransferOffer>,
  ApiError,
  readonly TransferOffer[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<TransferOffer>, ApiError, readonly TransferOffer[]>({
    mutationFn: (offers) =>
      runEach(offers, ({ address, accountId }) =>
        elasticIpsApi.enableTransfer(address.allocationId, accountId),
      ),
    onSuccess: () => invalidateEc2Areas(queryClient, ['elastic-ips']),
  });
}

export function useDisableTransfers(): UseMutationResult<
  BatchResult<ElasticIpSummary>,
  ApiError,
  readonly ElasticIpSummary[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<ElasticIpSummary>, ApiError, readonly ElasticIpSummary[]>({
    mutationFn: (addresses) =>
      runEach(addresses, (address) => elasticIpsApi.disableTransfer(address.allocationId)),
    onSuccess: () => invalidateEc2Areas(queryClient, ['elastic-ips']),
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
