import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useVpcMutation } from '../vpc-mutations';
import { invalidateAfterDelete, invalidateVpcAreas, vpcQueryKeys } from '../vpc-query-keys';
import { routeTablesApi } from './route-tables-api';
import type {
  CreateRouteTableInput,
  RouteInput,
  RouteTableDetail,
  RouteTableSummary,
  RouteTargets,
} from './route-table-types';

const AREA_KEY = vpcQueryKeys.area('route-tables');

export const routeTableQueryKeys = {
  list: (vpcId?: string) => [...AREA_KEY, 'list', vpcId ?? 'all'] as const,
  detail: (routeTableId: string) => vpcQueryKeys.resource('route-tables', routeTableId),
  targets: (routeTableId: string) =>
    [...vpcQueryKeys.resource('route-tables', routeTableId), 'targets'] as const,
};

export function useRouteTables(vpcId?: string): UseQueryResult<RouteTableSummary[], ApiError> {
  return useQuery<RouteTableSummary[], ApiError>({
    queryKey: routeTableQueryKeys.list(vpcId),
    queryFn: () => routeTablesApi.listRouteTables(vpcId),
  });
}

export function useRouteTable(routeTableId: string): UseQueryResult<RouteTableDetail, ApiError> {
  return useQuery<RouteTableDetail, ApiError>({
    queryKey: routeTableQueryKeys.detail(routeTableId),
    queryFn: () => routeTablesApi.getRouteTable(routeTableId),
    enabled: routeTableId !== '',
  });
}

export function useRouteTargets(routeTableId: string): UseQueryResult<RouteTargets, ApiError> {
  return useQuery<RouteTargets, ApiError>({
    queryKey: routeTableQueryKeys.targets(routeTableId),
    queryFn: () => routeTablesApi.getTargets(routeTableId),
    enabled: routeTableId !== '',
  });
}

export function useCreateRouteTable(): UseMutationResult<
  RouteTableSummary,
  ApiError,
  CreateRouteTableInput
> {
  const queryClient = useQueryClient();
  return useMutation<RouteTableSummary, ApiError, CreateRouteTableInput>({
    mutationFn: routeTablesApi.createRouteTable,
    onSuccess: () => invalidateVpcAreas(queryClient, ['route-tables', 'vpcs']),
  });
}

/** Routes decide the subnets' internet access and the resource map's connections. */
export function useSaveRoutes(
  routeTableId: string,
): UseMutationResult<void, ApiError, RouteInput[]> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, RouteInput[]>({
    mutationFn: (routes) => routeTablesApi.saveRoutes(routeTableId, routes),
    // A failed save may have applied part of the changes, so refresh either way
    onSettled: () => invalidateVpcAreas(queryClient, ['route-tables', 'subnets', 'vpcs']),
  });
}

export function useSaveSubnetAssociations(
  routeTableId: string,
): UseMutationResult<void, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string[]>({
    mutationFn: (subnetIds) => routeTablesApi.saveSubnetAssociations(routeTableId, subnetIds),
    onSettled: () => invalidateVpcAreas(queryClient, ['route-tables', 'subnets', 'vpcs']),
  });
}

export function useSaveEdgeAssociations(
  routeTableId: string,
): UseMutationResult<void, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string[]>({
    mutationFn: (gatewayIds) => routeTablesApi.saveEdgeAssociations(routeTableId, gatewayIds),
    onSettled: () => invalidateVpcAreas(queryClient, ['route-tables']),
  });
}

export function useSaveRoutePropagation(routeTableId: string) {
  return useVpcMutation<void, string[]>(
    (gatewayIds) => routeTablesApi.saveRoutePropagation(routeTableId, gatewayIds),
    { vpc: ['route-tables', 'subnets', 'vpcs'] },
  );
}

export function useSetMainRouteTable(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: routeTablesApi.setMain,
    onSuccess: () => invalidateVpcAreas(queryClient, ['route-tables', 'subnets', 'vpcs']),
  });
}

export function useDeleteRouteTable(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: routeTablesApi.deleteRouteTable,
    onSuccess: (_result, routeTableId) =>
      invalidateAfterDelete(queryClient, 'route-tables', [routeTableId], ['subnets', 'vpcs']),
  });
}
