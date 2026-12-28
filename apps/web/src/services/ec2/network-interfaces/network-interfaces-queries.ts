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
import { networkInterfacesApi } from './network-interfaces-api';
import type {
  CreateNetworkInterfaceInput,
  DetachInput,
  InstanceOption,
  IpAddressChange,
  Ipv6PrefixChange,
  NetworkInterfaceChange,
  NetworkInterfaceSummary,
} from './network-interface-types';

/** The emulator settles attachments in about half a second; poll until it has. */
const TRANSITION_POLL_MS = 1000;
const TRANSITIONAL_STATES = new Set(['attaching', 'detaching']);
/** An attachment shows on the instance too, so both areas refresh. */
const ATTACHMENT_AREAS: readonly Ec2QueryArea[] = [
  'network-interfaces',
  'instances',
  'elastic-ips',
];

export const networkInterfaceQueryKeys = {
  list: [...ec2QueryKeys.area('network-interfaces'), 'list'] as const,
  detail: (networkInterfaceId: string) =>
    ec2QueryKeys.resource('network-interfaces', networkInterfaceId),
  /** Under the instances area, so any instance change refreshes the lookup. */
  instanceOptions: [...ec2QueryKeys.area('instances'), 'network-security-options'] as const,
};

export function isInTransition(networkInterface: NetworkInterfaceSummary): boolean {
  return (
    TRANSITIONAL_STATES.has(networkInterface.status ?? '') ||
    TRANSITIONAL_STATES.has(networkInterface.attachment?.status ?? '')
  );
}

/** `enabled: false` waits, for a form that needs the interfaces only for one choice. */
export function useNetworkInterfaces({ enabled = true } = {}): UseQueryResult<
  NetworkInterfaceSummary[],
  ApiError
> {
  return useQuery<NetworkInterfaceSummary[], ApiError>({
    queryKey: networkInterfaceQueryKeys.list,
    queryFn: networkInterfacesApi.listNetworkInterfaces,
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some(isInTransition) ? TRANSITION_POLL_MS : false,
  });
}

export function useNetworkInterface(
  networkInterfaceId: string,
): UseQueryResult<NetworkInterfaceSummary, ApiError> {
  return useQuery<NetworkInterfaceSummary, ApiError>({
    queryKey: networkInterfaceQueryKeys.detail(networkInterfaceId),
    queryFn: () => networkInterfacesApi.getNetworkInterface(networkInterfaceId),
    refetchInterval: (query) =>
      query.state.data && isInTransition(query.state.data) ? TRANSITION_POLL_MS : false,
  });
}

export function useInstanceOptions(): UseQueryResult<InstanceOption[], ApiError> {
  return useQuery<InstanceOption[], ApiError>({
    queryKey: networkInterfaceQueryKeys.instanceOptions,
    queryFn: networkInterfacesApi.listInstanceOptions,
  });
}

export function useCreateNetworkInterface(): UseMutationResult<
  { networkInterfaceId: string },
  ApiError,
  CreateNetworkInterfaceInput
> {
  const queryClient = useQueryClient();
  return useMutation<{ networkInterfaceId: string }, ApiError, CreateNetworkInterfaceInput>({
    mutationFn: networkInterfacesApi.createNetworkInterface,
    onSuccess: () => invalidateEc2Areas(queryClient, ['network-interfaces']),
  });
}

export function useAttachNetworkInterface(
  networkInterfaceId: string,
): UseMutationResult<{ attachmentId: string }, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<{ attachmentId: string }, ApiError, string>({
    mutationFn: (instanceId) =>
      networkInterfacesApi.attachNetworkInterface(networkInterfaceId, instanceId),
    onSuccess: () => invalidateEc2Areas(queryClient, ATTACHMENT_AREAS),
  });
}

export function useDetachNetworkInterface(
  networkInterfaceId: string,
): UseMutationResult<void, ApiError, DetachInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, DetachInput>({
    mutationFn: (input) => networkInterfacesApi.detachNetworkInterface(networkInterfaceId, input),
    // Also after a failure: the attachment on the page may have ended
    onSettled: () => invalidateEc2Areas(queryClient, ATTACHMENT_AREAS),
  });
}

export function useChangeNetworkInterface(
  networkInterfaceId: string,
): UseMutationResult<void, ApiError, NetworkInterfaceChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, NetworkInterfaceChange>({
    mutationFn: (change) => networkInterfacesApi.changeNetworkInterface(networkInterfaceId, change),
    // Security groups of a primary interface are the instance's security groups. Refreshed after a
    // failure too: a refused change of several calls can leave a part behind
    onSettled: () => invalidateEc2Areas(queryClient, ['network-interfaces', 'instances']),
  });
}

export function useChangeIpAddresses(
  networkInterfaceId: string,
): UseMutationResult<void, ApiError, IpAddressChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, IpAddressChange>({
    mutationFn: (change) => networkInterfacesApi.changeIpAddresses(networkInterfaceId, change),
    // An Elastic IP address of an unassigned address loses its association. Refreshed after a
    // failure too: a part that could not be put back stays
    onSettled: () => invalidateEc2Areas(queryClient, ATTACHMENT_AREAS),
  });
}

export function useChangeIpv6Prefixes(
  networkInterfaceId: string,
): UseMutationResult<void, ApiError, Ipv6PrefixChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Ipv6PrefixChange>({
    mutationFn: (change) => networkInterfacesApi.changeIpv6Prefixes(networkInterfaceId, change),
    // Refreshed after a failure too: a refused change of two calls can leave a part behind
    onSettled: () => invalidateEc2Areas(queryClient, ['network-interfaces']),
  });
}

export function useDeleteNetworkInterfaces(): UseMutationResult<
  BatchResult<string>,
  ApiError,
  readonly string[]
> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<string>, ApiError, readonly string[]>({
    mutationFn: (networkInterfaceIds) =>
      runEach(networkInterfaceIds, networkInterfacesApi.deleteNetworkInterface),
    onSuccess: ({ succeeded }) =>
      invalidateAfterDelete(queryClient, 'network-interfaces', succeeded),
  });
}
