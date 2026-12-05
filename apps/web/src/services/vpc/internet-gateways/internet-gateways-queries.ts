import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import {
  invalidateAfterDelete,
  invalidateVpcAreas,
  type VpcQueryArea,
  vpcQueryKeys,
} from '../vpc-query-keys';
import {
  internetGatewaysApi,
  type CreateInternetGatewayInput,
  type InternetGatewaySummary,
} from './internet-gateways-api';

const AREA_KEY = vpcQueryKeys.area('internet-gateways');
/** An attachment changes the VPC's resource map, its routes' targets and internet access. */
const ATTACHMENT_AREAS: readonly VpcQueryArea[] = [
  'internet-gateways',
  'vpcs',
  'route-tables',
  'subnets',
];

export const internetGatewayQueryKeys = {
  list: [...AREA_KEY, 'list'] as const,
  detail: (internetGatewayId: string) =>
    vpcQueryKeys.resource('internet-gateways', internetGatewayId),
};

export function useInternetGateways(): UseQueryResult<InternetGatewaySummary[], ApiError> {
  return useQuery<InternetGatewaySummary[], ApiError>({
    queryKey: internetGatewayQueryKeys.list,
    queryFn: internetGatewaysApi.listInternetGateways,
  });
}

export function useInternetGateway(
  internetGatewayId: string,
): UseQueryResult<InternetGatewaySummary, ApiError> {
  return useQuery<InternetGatewaySummary, ApiError>({
    queryKey: internetGatewayQueryKeys.detail(internetGatewayId),
    queryFn: () => internetGatewaysApi.getInternetGateway(internetGatewayId),
    enabled: internetGatewayId !== '',
  });
}

export function useCreateInternetGateway(): UseMutationResult<
  InternetGatewaySummary,
  ApiError,
  CreateInternetGatewayInput
> {
  const queryClient = useQueryClient();
  return useMutation<InternetGatewaySummary, ApiError, CreateInternetGatewayInput>({
    mutationFn: internetGatewaysApi.createInternetGateway,
    onSuccess: () => invalidateVpcAreas(queryClient, ['internet-gateways']),
  });
}

export function useAttachInternetGateway(): UseMutationResult<
  void,
  ApiError,
  { internetGatewayId: string; vpcId: string }
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { internetGatewayId: string; vpcId: string }>({
    mutationFn: ({ internetGatewayId, vpcId }) =>
      internetGatewaysApi.attach(internetGatewayId, vpcId),
    onSuccess: () => invalidateVpcAreas(queryClient, ATTACHMENT_AREAS),
  });
}

export function useDetachInternetGateway(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: internetGatewaysApi.detach,
    onSuccess: () => invalidateVpcAreas(queryClient, ATTACHMENT_AREAS),
  });
}

export function useDeleteInternetGateway(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: internetGatewaysApi.deleteInternetGateway,
    onSuccess: (_result, internetGatewayId) =>
      invalidateAfterDelete(queryClient, 'internet-gateways', [internetGatewayId], ['vpcs']),
  });
}
