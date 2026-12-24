import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { isChanging } from './spot-request-rules';
import type {
  PlacementScoreInput,
  SpotFleetEvent,
  SpotFleetInstance,
  SpotFleetRole,
  SpotPlacementScore,
  SpotPricePoint,
  SpotPriceQuery,
  SpotRequest,
} from './spot-request-types';
import { spotRequestsApi } from './spot-requests-api';

const CHANGING_POLL_INTERVAL_MS = 2000;
const AREA = 'spot-requests';

/**
 * Changes each time the fleet moves on. As a part of a query key it loads the instances and the
 * history again, without which they would keep what they were a moment before the fleet settled.
 */
function progressOf(fleet: SpotRequest): string {
  return `${fleet.state} ${fleet.fleet?.fulfilledCapacity} ${fleet.fleet?.targetCapacity}`;
}

export const spotRequestQueryKeys = {
  list: [...ec2QueryKeys.area(AREA), 'list'] as const,
  detail: (requestId: string) => ec2QueryKeys.resource(AREA, requestId),
  instances: (fleet: SpotRequest) =>
    [...ec2QueryKeys.resource(AREA, fleet.requestId), 'instances', progressOf(fleet)] as const,
  history: (fleet: SpotRequest) =>
    [...ec2QueryKeys.resource(AREA, fleet.requestId), 'history', progressOf(fleet)] as const,
  roles: [...ec2QueryKeys.area(AREA), 'fleet-roles'] as const,
  regions: [...ec2QueryKeys.area(AREA), 'regions'] as const,
  prices: (query: SpotPriceQuery) => [...ec2QueryKeys.area(AREA), 'prices', query] as const,
};

/** A new or changed request settles within seconds; the page follows it until then. */
export function useSpotRequests(): UseQueryResult<SpotRequest[], ApiError> {
  return useQuery<SpotRequest[], ApiError>({
    queryKey: spotRequestQueryKeys.list,
    queryFn: spotRequestsApi.list,
    refetchInterval: ({ state }) =>
      state.data?.some(isChanging) ? CHANGING_POLL_INTERVAL_MS : false,
  });
}

export function useSpotRequest(requestId: string): UseQueryResult<SpotRequest, ApiError> {
  return useQuery<SpotRequest, ApiError>({
    queryKey: spotRequestQueryKeys.detail(requestId),
    queryFn: () => spotRequestsApi.get(requestId),
    refetchInterval: ({ state }) =>
      state.data && isChanging(state.data) ? CHANGING_POLL_INTERVAL_MS : false,
  });
}

export function useSpotFleetInstances(
  fleet: SpotRequest,
): UseQueryResult<SpotFleetInstance[], ApiError> {
  return useQuery<SpotFleetInstance[], ApiError>({
    queryKey: spotRequestQueryKeys.instances(fleet),
    queryFn: () => spotRequestsApi.listFleetInstances(fleet.requestId),
    placeholderData: keepPreviousData,
  });
}

export function useSpotFleetHistory(
  fleet: SpotRequest,
): UseQueryResult<SpotFleetEvent[], ApiError> {
  return useQuery<SpotFleetEvent[], ApiError>({
    queryKey: spotRequestQueryKeys.history(fleet),
    queryFn: () => spotRequestsApi.listFleetHistory(fleet.requestId),
    placeholderData: keepPreviousData,
  });
}

export function useSpotFleetRoles(): UseQueryResult<SpotFleetRole[], ApiError> {
  return useQuery<SpotFleetRole[], ApiError>({
    queryKey: spotRequestQueryKeys.roles,
    queryFn: spotRequestsApi.listFleetRoles,
  });
}

export function useScoredRegions(): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: spotRequestQueryKeys.regions,
    queryFn: spotRequestsApi.listRegions,
  });
}

export function useSpotPrices(query: SpotPriceQuery): UseQueryResult<SpotPricePoint[], ApiError> {
  return useQuery<SpotPricePoint[], ApiError>({
    queryKey: spotRequestQueryKeys.prices(query),
    queryFn: () => spotRequestsApi.listPrices(query),
  });
}

/** A mutation because it is asked for with a button, although it changes nothing. */
export function usePlacementScores(): UseMutationResult<
  SpotPlacementScore[],
  ApiError,
  PlacementScoreInput
> {
  return useMutation<SpotPlacementScore[], ApiError, PlacementScoreInput>({
    mutationFn: spotRequestsApi.scorePlacement,
  });
}

/** Any change of a request. Fleets start and end instances, so those lists refresh too. */
export function useSpotRequestChange<Input, Result>(
  change: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn: change,
    // Also after a failure: a change of several calls can have done its first part
    onSettled: () => invalidateEc2Areas(queryClient, [AREA, 'instances']),
  });
}
