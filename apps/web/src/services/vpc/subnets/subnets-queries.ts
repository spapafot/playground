import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { runEach, type BatchResult } from '../../ec2/security-groups/run-each';
import { invalidateAfterDelete, invalidateVpcAreas, vpcQueryKeys } from '../vpc-query-keys';
import { subnetsApi } from './subnets-api';
import type {
  CreateSubnetsInput,
  CreateSubnetsResult,
  SubnetSettingsInput,
  SubnetSummary,
} from './subnet-types';

const AREA_KEY = vpcQueryKeys.area('subnets');

export const subnetQueryKeys = {
  list: (vpcId?: string) => [...AREA_KEY, 'list', vpcId ?? 'all'] as const,
  detail: (subnetId: string) => vpcQueryKeys.resource('subnets', subnetId),
};

/** All subnets, or those of one VPC. */
export function useVpcSubnets(vpcId?: string): UseQueryResult<SubnetSummary[], ApiError> {
  return useQuery<SubnetSummary[], ApiError>({
    queryKey: subnetQueryKeys.list(vpcId),
    queryFn: () => subnetsApi.listSubnets(vpcId),
  });
}

export function useVpcSubnet(subnetId: string): UseQueryResult<SubnetSummary, ApiError> {
  return useQuery<SubnetSummary, ApiError>({
    queryKey: subnetQueryKeys.detail(subnetId),
    queryFn: () => subnetsApi.getSubnet(subnetId),
    enabled: subnetId !== '',
  });
}

export function useCreateSubnets(): UseMutationResult<
  CreateSubnetsResult,
  ApiError,
  CreateSubnetsInput
> {
  const queryClient = useQueryClient();
  return useMutation<CreateSubnetsResult, ApiError, CreateSubnetsInput>({
    mutationFn: subnetsApi.createSubnets,
    // A run that stopped half way still created subnets, so refresh either way
    onSettled: () => invalidateVpcAreas(queryClient, ['subnets', 'route-tables', 'vpcs']),
  });
}

export function useUpdateSubnetSettings(
  subnetId: string,
): UseMutationResult<void, ApiError, SubnetSettingsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SubnetSettingsInput>({
    mutationFn: (settings) => subnetsApi.updateSettings(subnetId, settings),
    // One call per setting: a failure may follow a saved setting
    onSettled: () => invalidateVpcAreas(queryClient, ['subnets']),
  });
}

export function useSetSubnetRouteTable(
  subnetId: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (routeTableId) => subnetsApi.setRouteTable(subnetId, routeTableId),
    onSuccess: () => invalidateVpcAreas(queryClient, ['subnets', 'route-tables', 'vpcs']),
  });
}

export function useDeleteSubnets(): UseMutationResult<BatchResult<string>, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<string>, ApiError, string[]>({
    mutationFn: (subnetIds) => runEach(subnetIds, subnetsApi.deleteSubnet),
    onSuccess: ({ succeeded }) =>
      invalidateAfterDelete(queryClient, 'subnets', succeeded, ['route-tables', 'vpcs']),
  });
}
