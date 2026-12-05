import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { placementGroupsApi } from './placement-groups-api';
import type { CreatePlacementGroupInput, PlacementGroupSummary } from './placement-group-types';

export const placementGroupQueryKeys = {
  list: [...ec2QueryKeys.area('placement-groups'), 'list'] as const,
};

export function usePlacementGroups(): UseQueryResult<PlacementGroupSummary[], ApiError> {
  return useQuery<PlacementGroupSummary[], ApiError>({
    queryKey: placementGroupQueryKeys.list,
    queryFn: placementGroupsApi.listPlacementGroups,
  });
}

export function useCreatePlacementGroup(): UseMutationResult<
  { groupName: string; groupId: string },
  ApiError,
  CreatePlacementGroupInput
> {
  const queryClient = useQueryClient();
  return useMutation<{ groupName: string; groupId: string }, ApiError, CreatePlacementGroupInput>({
    mutationFn: placementGroupsApi.createPlacementGroup,
    onSuccess: () => invalidateEc2Areas(queryClient, ['placement-groups']),
  });
}

export function useDeletePlacementGroup(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: placementGroupsApi.deletePlacementGroup,
    onSuccess: () => invalidateEc2Areas(queryClient, ['placement-groups']),
  });
}
