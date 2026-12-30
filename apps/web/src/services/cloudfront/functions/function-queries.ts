import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { refreshAfterDelete } from '../../../api/remove-queries-once-unused';
import { cloudFrontKeys, useCloudFrontChange, useDistributionChange } from '../cloudfront-queries';
import type {
  AssociationPlace,
  Edit,
  FunctionDetail,
  FunctionSettings,
  FunctionSummary,
  FunctionTest,
  FunctionTestResult,
  NewFunction,
  Tags,
} from '../cloudfront-types';

const FUNCTIONS = '/cloudfront/functions';
const FUNCTION_KEYS = [cloudFrontKeys.functions] as const;

function functionPath(name: string, part = ''): string {
  return `${FUNCTIONS}/${encodeURIComponent(name)}${part}`;
}

export function useFunctions(): UseQueryResult<FunctionSummary[], ApiError> {
  return useQuery<FunctionSummary[], ApiError>({
    queryKey: cloudFrontKeys.functionList,
    queryFn: async () => (await request<{ functions: FunctionSummary[] }>(FUNCTIONS)).functions,
  });
}

export function useFunction(name: string): UseQueryResult<FunctionDetail, ApiError> {
  return useQuery<FunctionDetail, ApiError>({
    queryKey: cloudFrontKeys.function(name),
    queryFn: async () => (await request<{ function: FunctionDetail }>(functionPath(name))).function,
  });
}

export function useCreateFunction(): UseMutationResult<void, ApiError, NewFunction> {
  return useCloudFrontChange(
    (input: NewFunction) => request<unknown>(FUNCTIONS, { method: 'POST', body: input }),
    FUNCTION_KEYS,
  );
}

export function useUpdateFunction(
  name: string,
): UseMutationResult<void, ApiError, Edit<FunctionSettings>> {
  return useCloudFrontChange(
    (edit: Edit<FunctionSettings>) =>
      request<void>(functionPath(name, '/details'), { method: 'PUT', body: edit }),
    FUNCTION_KEYS,
  );
}

export function useSaveFunctionCode(
  name: string,
): UseMutationResult<void, ApiError, { code: string; loaded: string }> {
  return useCloudFrontChange(
    (change: { code: string; loaded: string }) =>
      request<void>(functionPath(name, '/code'), { method: 'PUT', body: change }),
    FUNCTION_KEYS,
  );
}

export function saveFunctionTags(
  name: string,
  change: { tags: Tags; loaded: Tags },
): Promise<unknown> {
  return request<void>(functionPath(name, '/tags'), { method: 'PUT', body: change });
}

export function useTestFunction(
  name: string,
): UseMutationResult<FunctionTestResult, ApiError, FunctionTest> {
  return useMutation<FunctionTestResult, ApiError, FunctionTest>({
    mutationFn: async (test) =>
      (
        await request<{ testResult: FunctionTestResult }>(functionPath(name, '/test'), {
          method: 'POST',
          body: test,
        })
      ).testResult,
  });
}

/** The ETag is that of the code that the page shows, so nobody publishes what they didn't see. */
export function usePublishFunction(name: string): UseMutationResult<void, ApiError, string> {
  return useCloudFrontChange(
    (eTag: string) =>
      request<void>(functionPath(name, '/publish'), { method: 'POST', body: { eTag } }),
    FUNCTION_KEYS,
  );
}

export function useDeleteFunction(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (name) => request<void>(functionPath(name), { method: 'DELETE' }),
    onSuccess: (_result, name) =>
      refreshAfterDelete(queryClient, cloudFrontKeys.function(name), FUNCTION_KEYS),
  });
}

export function useAddAssociation(
  name: string,
): UseMutationResult<void, ApiError, AssociationPlace> {
  return useDistributionChange((place: AssociationPlace) =>
    request<unknown>(functionPath(name, '/associations'), { method: 'POST', body: place }),
  );
}

export function useRemoveAssociation(
  name: string,
): UseMutationResult<void, ApiError, AssociationPlace> {
  return useDistributionChange(({ distributionId, pathPattern, event }: AssociationPlace) => {
    const query = new URLSearchParams({
      distributionId,
      event,
      ...(pathPattern !== null && { pathPattern }),
    });
    return request<void>(functionPath(name, `/associations?${query.toString()}`), {
      method: 'DELETE',
    });
  });
}
