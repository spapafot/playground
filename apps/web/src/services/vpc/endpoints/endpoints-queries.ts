import { useMutation, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { Ec2QueryArea } from '../../ec2/ec2-query-keys';
import { useVpcDeletion, useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import { isEndpointChanging } from './endpoint-format';
import {
  type EndpointService,
  type EndpointSummary,
  endpointsApi,
  type UpdateEndpointInput,
} from './endpoints-api';

const POLL_INTERVAL_MS = 1500;

/**
 * Endpoints show in the resource map and as routes of their route tables, and an interface
 * endpoint takes an address and a network interface in each of its subnets.
 */
const OTHER_AREAS: readonly VpcQueryArea[] = ['vpcs', 'route-tables', 'subnets'];
const CHANGED_AREAS: { vpc: readonly VpcQueryArea[]; ec2: readonly Ec2QueryArea[] } = {
  vpc: ['endpoints', ...OTHER_AREAS],
  ec2: ['network-interfaces'],
};

export function useEndpoints(): UseQueryResult<EndpointSummary[], ApiError> {
  return useQuery<EndpointSummary[], ApiError>({
    queryKey: [...vpcQueryKeys.area('endpoints'), 'list'],
    queryFn: endpointsApi.list,
    refetchInterval: (query) =>
      query.state.data?.some(isEndpointChanging) ? POLL_INTERVAL_MS : false,
  });
}

export function useEndpoint(endpointId: string): UseQueryResult<EndpointSummary, ApiError> {
  return useQuery<EndpointSummary, ApiError>({
    queryKey: vpcQueryKeys.resource('endpoints', endpointId),
    queryFn: () => endpointsApi.get(endpointId),
    refetchInterval: (query) =>
      query.state.data && isEndpointChanging(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

/** The services of the create form. They only change with the emulator's release. */
export function useEndpointServices(): UseQueryResult<EndpointService[], ApiError> {
  return useQuery<EndpointService[], ApiError>({
    queryKey: [...vpcQueryKeys.area('endpoints'), 'services'],
    queryFn: () => endpointsApi.listServices(),
    staleTime: Infinity,
  });
}

/** "Verify service": looks up one service by the name another account shared. */
export function useVerifyEndpointService() {
  return useMutation<EndpointService[], ApiError, string>({
    mutationFn: (serviceName) => endpointsApi.listServices(serviceName),
  });
}

export function useCreateEndpoint() {
  return useVpcMutation(endpointsApi.create, CHANGED_AREAS);
}

export function useUpdateEndpoint(endpointId: string) {
  return useVpcMutation<void, UpdateEndpointInput>(
    (input) => endpointsApi.update(endpointId, input),
    CHANGED_AREAS,
  );
}

export function useDeleteEndpoint() {
  return useVpcDeletion(endpointsApi.delete, 'endpoints', {
    vpc: OTHER_AREAS,
    ec2: CHANGED_AREAS.ec2,
  });
}
