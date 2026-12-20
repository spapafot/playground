import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { queryKeys } from '../../../api/queries';
import type { ApiError } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import type { HttpApiDetail, RestApiDetail } from '../apigateway-types';
import {
  apiImportApi,
  type ImportHttpApiInput,
  type ImportRestApiInput,
  type ImportResult,
} from './api-import-api';

function useInvalidateApiList(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: apigatewayKeys.apis }),
      queryClient.invalidateQueries({ queryKey: queryKeys.services }),
    ]);
  };
}

export function useImportRestApi(): UseMutationResult<
  ImportResult<RestApiDetail>,
  ApiError,
  ImportRestApiInput
> {
  const invalidateApiList = useInvalidateApiList();
  return useMutation<ImportResult<RestApiDetail>, ApiError, ImportRestApiInput>({
    mutationFn: apiImportApi.importRestApi,
    onSuccess: invalidateApiList,
  });
}

export function useImportHttpApi(): UseMutationResult<
  ImportResult<HttpApiDetail>,
  ApiError,
  ImportHttpApiInput
> {
  const invalidateApiList = useInvalidateApiList();
  return useMutation<ImportResult<HttpApiDetail>, ApiError, ImportHttpApiInput>({
    mutationFn: apiImportApi.importHttpApi,
    onSuccess: invalidateApiList,
  });
}
