import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { route53Api } from '../route53-api';
import { route53Keys } from '../route53-queries';
import type { CidrLocation } from '../route53-types';

interface CreateCollectionVariables {
  name: string;
  locations: CidrLocation[];
}

interface SaveLocationsVariables {
  locations: CidrLocation[];
  /** As they were when the dialog opened. */
  loaded: CidrLocation[];
}

function useRefreshCollections() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: route53Keys.cidrCollections });
}

export function useCreateCidrCollection(): UseMutationResult<
  string,
  ApiError,
  CreateCollectionVariables
> {
  const refresh = useRefreshCollections();
  return useMutation<string, ApiError, CreateCollectionVariables>({
    mutationFn: ({ name, locations }) => route53Api.createCidrCollection(name, locations),
    onSuccess: refresh,
  });
}

export function useSaveCidrLocations(
  collectionId: string,
): UseMutationResult<void, ApiError, SaveLocationsVariables> {
  const refresh = useRefreshCollections();
  return useMutation<void, ApiError, SaveLocationsVariables>({
    mutationFn: ({ locations, loaded }) =>
      route53Api.saveCidrLocations(collectionId, locations, loaded),
    onSettled: refresh,
  });
}

export function useDeleteCidrCollection(): UseMutationResult<void, ApiError, string> {
  const refresh = useRefreshCollections();
  return useMutation<void, ApiError, string>({
    mutationFn: route53Api.deleteCidrCollection,
    onSettled: refresh,
  });
}
