import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { metricQueriesApi } from './metric-queries-api';
import type {
  LoadedMetricQuery,
  MetricQueryDefinition,
  MetricQueryInput,
  MetricQuerySummary,
  MetricQueryType,
} from './metric-queries-types';

/** Query Studio lists and edits Metrics Insights definitions only. */
const SQL_TYPE: MetricQueryType = 'SQL';

export const metricQueriesQueryKeys = {
  queries: ['cloudwatch', 'metric-queries'] as const,
  query: (id: string) => ['cloudwatch', 'metric-queries', id] as const,
};

export function useSavedMetricQueries(): UseQueryResult<MetricQuerySummary[], ApiError> {
  return useQuery<MetricQuerySummary[], ApiError>({
    queryKey: metricQueriesQueryKeys.queries,
    queryFn: metricQueriesApi.listQueries,
  });
}

export function useSavedMetricQuery(
  id: string | null,
): UseQueryResult<MetricQueryDefinition, ApiError> {
  return useQuery<MetricQueryDefinition, ApiError>({
    queryKey: metricQueriesQueryKeys.query(id ?? ''),
    queryFn: () => metricQueriesApi.getQuery(id ?? ''),
    enabled: id !== null,
  });
}

function useInvalidateQueries(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: metricQueriesQueryKeys.queries });
}

export function useCreateSavedMetricQuery(): UseMutationResult<
  MetricQueryDefinition,
  ApiError,
  MetricQueryInput
> {
  const invalidate = useInvalidateQueries();
  return useMutation<MetricQueryDefinition, ApiError, MetricQueryInput>({
    mutationFn: metricQueriesApi.createQuery,
    onSuccess: invalidate,
  });
}

export interface UpdateMetricQueryVariables {
  id: string;
  input: MetricQueryInput;
  /** The query as it was opened. */
  loaded: LoadedMetricQuery;
}

export function useUpdateSavedMetricQuery(): UseMutationResult<
  MetricQueryDefinition,
  ApiError,
  UpdateMetricQueryVariables
> {
  const invalidate = useInvalidateQueries();
  return useMutation<MetricQueryDefinition, ApiError, UpdateMetricQueryVariables>({
    mutationFn: ({ id, input, loaded }) => metricQueriesApi.updateQuery(id, input, loaded),
    // Also after a failure: the query may have changed elsewhere
    onSettled: invalidate,
  });
}

export interface RenameMetricQueryVariables {
  id: string;
  oldPath: string;
  path: string;
}

/** Changes the path only: the API keeps the expression, whoever saved it last. */
export function useRenameSavedMetricQuery(): UseMutationResult<
  MetricQueryDefinition,
  ApiError,
  RenameMetricQueryVariables
> {
  const invalidate = useInvalidateQueries();
  return useMutation<MetricQueryDefinition, ApiError, RenameMetricQueryVariables>({
    mutationFn: async ({ id, oldPath, path }) => {
      const { expression } = await metricQueriesApi.getQuery(id);
      const loaded = { path: oldPath, expression, type: SQL_TYPE };
      return metricQueriesApi.updateQuery(id, { ...loaded, path }, loaded);
    },
    onSettled: invalidate,
  });
}

export function useDeleteSavedMetricQuery(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateQueries();
  return useMutation<void, ApiError, string>({
    mutationFn: metricQueriesApi.deleteQuery,
    onSuccess: async (_result, id) => {
      queryClient.removeQueries({ queryKey: metricQueriesQueryKeys.query(id), exact: true });
      await invalidate();
    },
  });
}
