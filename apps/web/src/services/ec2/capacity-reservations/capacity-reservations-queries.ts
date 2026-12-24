import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { isReservationChanging } from './capacity-reservation-rules';
import type {
  CapacityBlockOffering,
  CapacityBlockSearch,
  CapacityReservationDetail,
  CapacityReservationSummary,
} from './capacity-reservation-types';
import { capacityReservationsApi } from './capacity-reservations-api';

const POLL_INTERVAL_MS = 2000;

export const capacityReservationQueryKeys = {
  list: [...ec2QueryKeys.area('capacity-reservations'), 'list'] as const,
  detail: (id: string) => ec2QueryKeys.resource('capacity-reservations', id),
};

/** `enabled: false` waits, for a form that needs the reservations only for one choice. */
export function useCapacityReservations({ enabled = true } = {}): UseQueryResult<
  CapacityReservationSummary[],
  ApiError
> {
  return useQuery<CapacityReservationSummary[], ApiError>({
    enabled,
    queryKey: capacityReservationQueryKeys.list,
    queryFn: capacityReservationsApi.list,
    refetchInterval: (query) =>
      query.state.data?.some(isReservationChanging) ? POLL_INTERVAL_MS : false,
  });
}

export function useCapacityReservation(
  capacityReservationId: string,
): UseQueryResult<CapacityReservationDetail, ApiError> {
  return useQuery<CapacityReservationDetail, ApiError>({
    queryKey: capacityReservationQueryKeys.detail(capacityReservationId),
    queryFn: () => capacityReservationsApi.get(capacityReservationId),
    refetchInterval: (query) =>
      query.state.data && isReservationChanging(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

/** Any change of a reservation; the lists and the open detail page are refreshed after it. */
export function useCapacityReservationChange<Input, Result>(
  change: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn: change,
    // Also after a failure: a purchase can have worked although its tags were refused
    onSettled: () => invalidateEc2Areas(queryClient, ['capacity-reservations']),
  });
}

/** Runs on "Find Capacity Blocks" only, so it is a mutation although it changes nothing. */
export function useCapacityBlockSearch(): UseMutationResult<
  CapacityBlockOffering[],
  ApiError,
  CapacityBlockSearch
> {
  return useMutation<CapacityBlockOffering[], ApiError, CapacityBlockSearch>({
    mutationFn: capacityReservationsApi.findBlockOfferings,
  });
}
