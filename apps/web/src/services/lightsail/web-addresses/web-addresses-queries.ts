import {
  useMutation,
  useQuery,
  type QueryKey,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import { webAddressesApi } from './web-addresses-api';
import type {
  AttachWebAddressInput,
  CreateWebAddressInput,
  DetachWebAddressInput,
  TransferWebAddressInput,
  WebAddressAvailability,
  WebAddressSummary,
} from './web-addresses-types';

const TRANSITIONAL_STATES = new Set(['CREATING', 'ATTACHING', 'DETACHING', 'TRANSFERRING']);

/** A distribution shows its web address too, so an attachment refreshes both. */
const ATTACHMENT_KEYS: readonly QueryKey[] = [
  lightsailQueryKeys.webAddresses,
  lightsailQueryKeys.distributions,
];

export function useWebAddresses(): UseQueryResult<WebAddressSummary[], ApiError> {
  return useQuery<WebAddressSummary[], ApiError>({
    queryKey: lightsailQueryKeys.webAddresses,
    queryFn: webAddressesApi.list,
    refetchInterval: pollWhile((webAddresses: WebAddressSummary[]) =>
      webAddresses.some(({ state }) => TRANSITIONAL_STATES.has(state)),
    ),
  });
}

/** Runs on a click, and its answer is out of date a moment later: a mutation, not a query. */
export function useCheckWebAddress(): UseMutationResult<WebAddressAvailability, ApiError, string> {
  return useMutation<WebAddressAvailability, ApiError, string>({
    mutationFn: webAddressesApi.checkAvailability,
  });
}

export function useCreateWebAddress(): UseMutationResult<
  WebAddressSummary,
  ApiError,
  CreateWebAddressInput
> {
  return useLightsailMutation(webAddressesApi.create, [lightsailQueryKeys.webAddresses]);
}

export function useDeleteWebAddress(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(webAddressesApi.delete, [lightsailQueryKeys.webAddresses]);
}

export function useAttachWebAddress(): UseMutationResult<void, ApiError, AttachWebAddressInput> {
  return useLightsailMutation(webAddressesApi.attach, ATTACHMENT_KEYS);
}

export function useTransferWebAddress(): UseMutationResult<
  void,
  ApiError,
  TransferWebAddressInput
> {
  return useLightsailMutation(webAddressesApi.transfer, ATTACHMENT_KEYS);
}

export function useDetachWebAddress(): UseMutationResult<void, ApiError, DetachWebAddressInput> {
  return useLightsailMutation(webAddressesApi.detach, ATTACHMENT_KEYS);
}
