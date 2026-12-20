import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { TRANSITION_POLL_INTERVAL_MS, useInvalidateTables } from '../dynamodb-queries';
import type { ImportInput, TableImport } from '../dynamodb-types';
import { importsApi } from './imports-api';

export const importKeys = {
  all: ['dynamodb', 'imports'] as const,
  detail: (importArn: string) => ['dynamodb', 'imports', importArn] as const,
};

const IN_PROGRESS = 'IN_PROGRESS';

export function useImports(): UseQueryResult<TableImport[], ApiError> {
  return useQuery<TableImport[], ApiError>({
    queryKey: importKeys.all,
    queryFn: importsApi.listImports,
    refetchInterval: (query) =>
      query.state.data?.some((tableImport) => tableImport.status === IN_PROGRESS)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useImport(importArn: string): UseQueryResult<TableImport, ApiError> {
  return useQuery<TableImport, ApiError>({
    queryKey: importKeys.detail(importArn),
    queryFn: () => importsApi.getImport(importArn),
    enabled: importArn !== '',
    refetchInterval: (query) =>
      query.state.data?.status === IN_PROGRESS ? TRANSITION_POLL_INTERVAL_MS : false,
  });
}

/** An import creates its table, so the table lists refresh too. */
export function useImportTable(): UseMutationResult<TableImport, ApiError, ImportInput> {
  const queryClient = useQueryClient();
  const invalidateTables = useInvalidateTables();
  return useMutation<TableImport, ApiError, ImportInput>({
    mutationFn: importsApi.importTable,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: importKeys.all }),
        invalidateTables(),
      ]);
    },
  });
}
