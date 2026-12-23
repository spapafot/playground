import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { isSettling } from './reserved-instances-rules';
import { reservedInstancesApi } from './reserved-instances-api';
import type {
  ExchangeInput,
  ExchangeQuote,
  MarketplaceListing,
  OfferingSearchInput,
  ReservedInstances,
  ReservedInstancesOffering,
} from './reserved-instances-types';

const POLL_INTERVAL_MS = 2000;
/** A modification retires the old Reserved Instances about a second after it is accepted. */
const SETTLE_DELAY_MS = 2000;

const areaKey = ec2QueryKeys.area('reserved-instances');

export function useReservedInstances(): UseQueryResult<ReservedInstances[], ApiError> {
  return useQuery<ReservedInstances[], ApiError>({
    queryKey: [...areaKey, 'list'],
    queryFn: reservedInstancesApi.list,
    refetchInterval: (query) => (query.state.data?.some(isSettling) ? POLL_INTERVAL_MS : false),
  });
}

export function useMarketplaceListings(): UseQueryResult<MarketplaceListing[], ApiError> {
  return useQuery<MarketplaceListing[], ApiError>({
    queryKey: [...areaKey, 'listings'],
    queryFn: reservedInstancesApi.listings,
  });
}

/** The types that are sold never change, so they are asked for once. */
export function useOfferedInstanceTypes(): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: [...areaKey, 'offered-instance-types'],
    queryFn: reservedInstancesApi.offeredInstanceTypes,
    staleTime: Infinity,
  });
}

/** Runs on "Search" only, so it is a mutation although it changes nothing. */
export function useOfferingSearch(): UseMutationResult<
  ReservedInstancesOffering[],
  ApiError,
  OfferingSearchInput
> {
  return useMutation<ReservedInstancesOffering[], ApiError, OfferingSearchInput>({
    mutationFn: reservedInstancesApi.findOfferings,
  });
}

export function useExchangeQuote(): UseMutationResult<ExchangeQuote, ApiError, ExchangeInput> {
  return useMutation<ExchangeQuote, ApiError, ExchangeInput>({
    mutationFn: reservedInstancesApi.quoteExchange,
  });
}

/** Any change; the list and the listings are refreshed after it, and again when it has settled. */
export function useReservedInstancesChange<Input, Result>(
  change: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  const refresh = () => invalidateEc2Areas(queryClient, ['reserved-instances']);
  return useMutation<Result, ApiError, Input>({
    mutationFn: change,
    onSuccess: () => {
      window.setTimeout(() => void refresh(), SETTLE_DELAY_MS);
      return refresh();
    },
  });
}
