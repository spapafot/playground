import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useVpcMutation } from '../vpc-mutations';
import {
  invalidateAfterDelete,
  invalidateVpcAreas,
  VPC_QUERY_AREAS,
  vpcQueryKeys,
} from '../vpc-query-keys';
import { vpcsApi } from './vpcs-api';
import type {
  AddedCidrBlock,
  AddVpcCidrBlockInput,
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

const CIDR_POLL_MS = 1000;

/** A new block takes a moment to become "associated". */
function hasPendingCidrBlock(vpc: VpcDetail | undefined): boolean {
  return [...(vpc?.ipv4CidrBlocks ?? []), ...(vpc?.ipv6CidrBlocks ?? [])].some(
    (block) => block.state === 'associating',
  );
}

export function useVpc(vpcId: string): UseQueryResult<VpcDetail, ApiError> {
  return useQuery<VpcDetail, ApiError>({
    queryKey: vpcsQueryKeys.detail(vpcId),
    queryFn: () => vpcsApi.getVpc(vpcId),
    enabled: vpcId !== '',
    refetchInterval: ({ state }) => (hasPendingCidrBlock(state.data) ? CIDR_POLL_MS : false),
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

/** The default VPC comes with subnets, a route table, a gateway and a network ACL. */
export function useCreateDefaultVpc(): UseMutationResult<VpcDetail, ApiError, void> {
  return useVpcMutation(vpcsApi.createDefaultVpc, { vpc: VPC_QUERY_AREAS });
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

export function useAddVpcCidrBlock(
  vpcId: string,
): UseMutationResult<AddedCidrBlock, ApiError, AddVpcCidrBlockInput> {
  return useVpcMutation((input) => vpcsApi.addCidrBlock(vpcId, input), { vpc: ['vpcs'] });
}

/** Called with the block's association ID. */
export function useRemoveVpcCidrBlock(vpcId: string): UseMutationResult<void, ApiError, string> {
  return useVpcMutation((associationId) => vpcsApi.removeCidrBlock(vpcId, associationId), {
    vpc: ['vpcs'],
  });
}

/** Delete VPC removes what is in the VPC too, so the lists of every area refresh. */
export function useDeleteVpc(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: vpcsApi.deleteVpc,
    onSuccess: (_result, vpcId) =>
      invalidateAfterDelete(
        queryClient,
        'vpcs',
        [vpcId],
        VPC_QUERY_AREAS.filter((area) => area !== 'vpcs'),
      ),
    // Parts of the VPC can be gone when a later step fails
    onError: () => invalidateVpcAreas(queryClient, VPC_QUERY_AREAS),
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
