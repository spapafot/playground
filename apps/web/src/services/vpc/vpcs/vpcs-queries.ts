import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { invalidateVpcAreas, vpcQueryKeys } from '../vpc-query-keys';
import { vpcsApi } from './vpcs-api';
import type {
  InternetGatewayOption,
  VpcDetail,
  VpcResourceMap,
  VpcSettingsInput,
  VpcSummary,
} from './vpcs-types';

export const vpcsQueryKeys = {
  list: vpcQueryKeys.area('vpcs'),
  detail: (vpcId: string) => vpcQueryKeys.resource('vpcs', vpcId),
  resourceMap: (vpcId: string) => [...vpcQueryKeys.resource('vpcs', vpcId), 'resource-map'],
  // Under the Internet gateways area's prefix, so its changes refresh this lookup too
  internetGatewayOptions: [...vpcQueryKeys.area('internet-gateways'), 'vpc-attach-options'],
};

export function useVpcList(): UseQueryResult<VpcSummary[], ApiError> {
  return useQuery<VpcSummary[], ApiError>({
    queryKey: vpcsQueryKeys.list,
    queryFn: vpcsApi.listVpcs,
  });
}

export function useVpc(vpcId: string): UseQueryResult<VpcDetail, ApiError> {
  return useQuery<VpcDetail, ApiError>({
    queryKey: vpcsQueryKeys.detail(vpcId),
    queryFn: () => vpcsApi.getVpc(vpcId),
    enabled: vpcId !== '',
  });
}

export function useVpcResourceMap(vpcId: string): UseQueryResult<VpcResourceMap, ApiError> {
  return useQuery<VpcResourceMap, ApiError>({
    queryKey: vpcsQueryKeys.resourceMap(vpcId),
    queryFn: () => vpcsApi.getResourceMap(vpcId),
    enabled: vpcId !== '',
  });
}

export function useInternetGatewayOptions(): UseQueryResult<InternetGatewayOption[], ApiError> {
  return useQuery<InternetGatewayOption[], ApiError>({
    queryKey: vpcsQueryKeys.internetGatewayOptions,
    queryFn: vpcsApi.listInternetGateways,
  });
}

interface UpdateSettingsVariables {
  vpcId: string;
  settings: VpcSettingsInput;
}

export function useUpdateVpcSettings(): UseMutationResult<void, ApiError, UpdateSettingsVariables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdateSettingsVariables>({
    mutationFn: ({ vpcId, settings }) => vpcsApi.updateSettings(vpcId, settings),
    onSuccess: () => invalidateVpcAreas(queryClient, ['vpcs']),
  });
}

/**
 * Delete VPC removes the subnets, route tables and gateways too, so their lists refresh. The
 * deleted VPC's own queries are left out: the page showing them is still mounted until it
 * moves on, and refetching them would only answer 404.
 */
export function useDeleteVpc(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: vpcsApi.deleteVpc,
    onSuccess: async (_result, vpcId) => {
      const deletedKey = vpcsQueryKeys.detail(vpcId);
      await Promise.all([
        invalidateVpcAreas(queryClient, ['subnets', 'route-tables', 'internet-gateways']),
        queryClient.invalidateQueries({
          queryKey: vpcsQueryKeys.list,
          predicate: (query) => query.queryKey[deletedKey.length - 1] !== vpcId,
        }),
      ]);
    },
  });
}

interface AttachInternetGatewayVariables {
  internetGatewayId: string;
  vpcId: string;
}

export function useAttachVpcInternetGateway(): UseMutationResult<
  void,
  ApiError,
  AttachInternetGatewayVariables
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, AttachInternetGatewayVariables>({
    mutationFn: ({ internetGatewayId, vpcId }) =>
      vpcsApi.attachInternetGateway(internetGatewayId, vpcId),
    onSuccess: () => invalidateVpcAreas(queryClient, ['vpcs', 'internet-gateways']),
  });
}
