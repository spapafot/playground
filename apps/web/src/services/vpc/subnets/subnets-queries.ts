import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { runEach, type BatchResult } from '../../ec2/security-groups/run-each';
import { useVpcMutation } from '../vpc-mutations';
import { invalidateAfterDelete, invalidateVpcAreas, vpcQueryKeys } from '../vpc-query-keys';
import { subnetsApi } from './subnets-api';
import type {
  CidrReservation,
  CreateCidrReservationInput,
  CreateSubnetsInput,
  CreateSubnetsResult,
  SubnetIpv6CidrBlock,
  SubnetSettingsInput,
  SubnetSummary,
} from './subnet-types';

const AREA_KEY = vpcQueryKeys.area('subnets');

/** The areas that show which subnets there are. A new subnet joins the default network ACL. */
const CONTAINING_AREAS = ['subnets', 'route-tables', 'network-acls', 'vpcs'] as const;

export const subnetQueryKeys = {
  list: (vpcId?: string) => [...AREA_KEY, 'list', vpcId ?? 'all'] as const,
  detail: (subnetId: string) => vpcQueryKeys.resource('subnets', subnetId),
  cidrReservations: (subnetId: string) =>
    [...vpcQueryKeys.resource('subnets', subnetId), 'cidr-reservations'] as const,
};

/** All subnets, or those of one VPC. */
export function useVpcSubnets(
  vpcId?: string,
  { enabled = true }: { enabled?: boolean } = {},
): UseQueryResult<SubnetSummary[], ApiError> {
  return useQuery<SubnetSummary[], ApiError>({
    queryKey: subnetQueryKeys.list(vpcId),
    queryFn: () => subnetsApi.listSubnets(vpcId),
    enabled,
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
    onSettled: () => invalidateVpcAreas(queryClient, CONTAINING_AREAS),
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

export function useAddSubnetIpv6CidrBlock(
  subnetId: string,
): UseMutationResult<SubnetIpv6CidrBlock, ApiError, string> {
  return useVpcMutation((cidrBlock) => subnetsApi.addIpv6CidrBlock(subnetId, cidrBlock), {
    vpc: ['subnets'],
  });
}

/** Called with the block's association ID. */
export function useRemoveSubnetIpv6CidrBlock(
  subnetId: string,
): UseMutationResult<void, ApiError, string> {
  return useVpcMutation(
    (associationId) => subnetsApi.removeIpv6CidrBlock(subnetId, associationId),
    { vpc: ['subnets'] },
  );
}

export function useCidrReservations(subnetId: string): UseQueryResult<CidrReservation[], ApiError> {
  return useQuery<CidrReservation[], ApiError>({
    queryKey: subnetQueryKeys.cidrReservations(subnetId),
    queryFn: () => subnetsApi.listCidrReservations(subnetId),
    enabled: subnetId !== '',
  });
}

export function useCreateCidrReservation(
  subnetId: string,
): UseMutationResult<CidrReservation, ApiError, CreateCidrReservationInput> {
  return useVpcMutation((input) => subnetsApi.createCidrReservation(subnetId, input), {
    vpc: ['subnets'],
  });
}

/** Called with the reservation's ID. */
export function useDeleteCidrReservation(
  subnetId: string,
): UseMutationResult<void, ApiError, string> {
  return useVpcMutation(
    (reservationId) => subnetsApi.deleteCidrReservation(subnetId, reservationId),
    { vpc: ['subnets'] },
  );
}

export function useDeleteSubnets(): UseMutationResult<BatchResult<string>, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult<string>, ApiError, string[]>({
    mutationFn: (subnetIds) => runEach(subnetIds, subnetsApi.deleteSubnet),
    onSuccess: ({ succeeded }) =>
      invalidateAfterDelete(
        queryClient,
        'subnets',
        succeeded,
        CONTAINING_AREAS.filter((area) => area !== 'subnets'),
      ),
  });
}
