import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { rdsKeys, TRANSITION_POLL_INTERVAL_MS, useRdsMutation } from '../rds-queries';
import { reservationsApi } from './reservations-api';
import { isSettlingReservation } from './reservations-format';
import type {
  CapacityReservation,
  CreateCapacityReservationInput,
  ModifyCapacityReservationInput,
  PurchaseReservedInstanceInput,
  ReservedInstance,
  ReservedOffering,
} from './reservations-types';

// The offerings never change while the emulator runs
const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;

const RESERVED_INSTANCES = rdsKeys.area('reserved-instances');
const RESERVED_OFFERINGS = rdsKeys.area('reserved-offerings');
const CAPACITY_RESERVATIONS = rdsKeys.area('capacity-reservations');

function pollWhileSettling(states: readonly string[]): number | false {
  return states.some(isSettlingReservation) ? TRANSITION_POLL_INTERVAL_MS : false;
}

/** Every reserved instance; polls while a payment is pending. */
export function useReservedInstances(): UseQueryResult<ReservedInstance[], ApiError> {
  return useQuery<ReservedInstance[], ApiError>({
    queryKey: RESERVED_INSTANCES,
    queryFn: reservationsApi.listReservedInstances,
    refetchInterval: (query) => pollWhileSettling((query.state.data ?? []).map((r) => r.state)),
  });
}

export function useReservedInstance(id: string): UseQueryResult<ReservedInstance, ApiError> {
  return useQuery<ReservedInstance, ApiError>({
    queryKey: [...RESERVED_INSTANCES, id],
    queryFn: () => reservationsApi.getReservedInstance(id),
    refetchInterval: (query) => pollWhileSettling(query.state.data ? [query.state.data.state] : []),
  });
}

export function useReservedProducts(): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: [...RESERVED_OFFERINGS, 'products'],
    queryFn: reservationsApi.listProducts,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

/** The offerings of one product; idle until one is chosen. */
export function useReservedOfferings(
  product: string | null,
): UseQueryResult<ReservedOffering[], ApiError> {
  return useQuery<ReservedOffering[], ApiError>({
    queryKey: [...RESERVED_OFFERINGS, 'by-product', product],
    queryFn: () => reservationsApi.listOfferings(product ?? ''),
    enabled: product !== null,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function usePurchaseReservedInstance(): UseMutationResult<
  ReservedInstance,
  ApiError,
  PurchaseReservedInstanceInput
> {
  return useRdsMutation(reservationsApi.purchaseReservedInstance, () => [RESERVED_INSTANCES]);
}

/** Every capacity reservation; polls while one of them is changing. */
export function useCapacityReservations(): UseQueryResult<CapacityReservation[], ApiError> {
  return useQuery<CapacityReservation[], ApiError>({
    queryKey: CAPACITY_RESERVATIONS,
    queryFn: reservationsApi.listCapacityReservations,
    refetchInterval: (query) => pollWhileSettling((query.state.data ?? []).map((r) => r.state)),
  });
}

export function useCapacityReservation(id: string): UseQueryResult<CapacityReservation, ApiError> {
  return useQuery<CapacityReservation, ApiError>({
    queryKey: [...CAPACITY_RESERVATIONS, id],
    queryFn: () => reservationsApi.getCapacityReservation(id),
    refetchInterval: (query) => pollWhileSettling(query.state.data ? [query.state.data.state] : []),
  });
}

export function useCreateCapacityReservation(): UseMutationResult<
  CapacityReservation,
  ApiError,
  CreateCapacityReservationInput
> {
  return useRdsMutation(reservationsApi.createCapacityReservation, () => [CAPACITY_RESERVATIONS]);
}

export function useModifyCapacityReservation(
  id: string,
): UseMutationResult<CapacityReservation, ApiError, ModifyCapacityReservationInput> {
  return useRdsMutation(
    (input: ModifyCapacityReservationInput) => reservationsApi.modifyCapacityReservation(id, input),
    () => [CAPACITY_RESERVATIONS],
  );
}

export function useCancelCapacityReservation(): UseMutationResult<void, ApiError, string> {
  return useRdsMutation(reservationsApi.cancelCapacityReservation, () => [CAPACITY_RESERVATIONS]);
}
