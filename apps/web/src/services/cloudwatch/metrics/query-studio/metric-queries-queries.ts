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
  MetricQueryDefinition,
  MetricQueryInput,
  MetricQuerySummary,
} from './metric-queries-types';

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

export function useUpdateSavedMetricQuery(): UseMutationResult<
  MetricQueryDefinition,
  ApiError,
  { id: string; input: MetricQueryInput }
> {
  const invalidate = useInvalidateQueries();
  return useMutation<MetricQueryDefinition, ApiError, { id: string; input: MetricQueryInput }>({
    mutationFn: ({ id, input }) => metricQueriesApi.updateQuery(id, input),
    onSuccess: invalidate,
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
