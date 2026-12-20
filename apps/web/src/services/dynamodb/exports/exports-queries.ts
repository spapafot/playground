import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { TRANSITION_POLL_INTERVAL_MS } from '../dynamodb-queries';
import type { ExportInput, TableExport } from '../dynamodb-types';
import { exportsApi } from './exports-api';

export const exportKeys = {
  all: ['dynamodb', 'exports'] as const,
  detail: (exportArn: string) => ['dynamodb', 'exports', exportArn] as const,
};

const IN_PROGRESS = 'IN_PROGRESS';

export function useExports(): UseQueryResult<TableExport[], ApiError> {
  return useQuery<TableExport[], ApiError>({
    queryKey: exportKeys.all,
    queryFn: exportsApi.listExports,
    refetchInterval: (query) =>
      query.state.data?.some((tableExport) => tableExport.status === IN_PROGRESS)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useExport(exportArn: string): UseQueryResult<TableExport, ApiError> {
  return useQuery<TableExport, ApiError>({
    queryKey: exportKeys.detail(exportArn),
    queryFn: () => exportsApi.getExport(exportArn),
    enabled: exportArn !== '',
    refetchInterval: (query) =>
      query.state.data?.status === IN_PROGRESS ? TRANSITION_POLL_INTERVAL_MS : false,
  });
}

export function useExportTable(): UseMutationResult<TableExport, ApiError, ExportInput> {
  const queryClient = useQueryClient();
  return useMutation<TableExport, ApiError, ExportInput>({
    mutationFn: exportsApi.exportTable,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: exportKeys.all }),
  });
}
