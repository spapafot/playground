import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import type { HttpApiDetail, RestApiDetail } from '../apigateway-types';
import {
  apiSettingsApi,
  type HttpApiExportInput,
  type HttpApiSettingsInput,
  type RestApiSettingsChanges,
} from './api-settings-api';

/** The list shows the names, so it refreshes with the API. */
export function useUpdateHttpApi(
  apiId: string,
): UseMutationResult<HttpApiDetail, ApiError, Partial<HttpApiSettingsInput>> {
  const queryClient = useQueryClient();
  return useMutation<HttpApiDetail, ApiError, Partial<HttpApiSettingsInput>>({
    mutationFn: (input) => apiSettingsApi.updateHttpApi(apiId, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpApi(apiId), exact: true }),
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.apis }),
      ]),
  });
}

export function useUpdateRestApiSettings(
  apiId: string,
): UseMutationResult<RestApiDetail, ApiError, RestApiSettingsChanges> {
  const queryClient = useQueryClient();
  return useMutation<RestApiDetail, ApiError, RestApiSettingsChanges>({
    mutationFn: (input) => apiSettingsApi.updateRestApi(apiId, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.restApi(apiId), exact: true }),
        queryClient.invalidateQueries({ queryKey: apigatewayKeys.apis }),
      ]),
  });
}

export function useExportHttpApi(
  apiId: string,
): UseMutationResult<string, ApiError, HttpApiExportInput> {
  return useMutation<string, ApiError, HttpApiExportInput>({
    mutationFn: (input) => apiSettingsApi.exportHttpApi(apiId, input),
  });
}
