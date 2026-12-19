import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { insightsApi } from './insights-api';
import { isQueryRunning } from './insights-model';
import type { QueryResult, QuerySummary, StartQueryInput } from './insights-types';

/** How often a running query is asked for its results; the emulator needs about half a second. */
export const QUERY_POLL_INTERVAL_MS = 1000;

export const insightsQueryKeys = {
  history: ['cloudwatch', 'insights', 'history'] as const,
  results: (queryId: string) => ['cloudwatch', 'insights', 'results', queryId] as const,
};

export function useStartQuery(): UseMutationResult<string, ApiError, StartQueryInput> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, StartQueryInput>({
    mutationFn: insightsApi.startQuery,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: insightsQueryKeys.history });
    },
  });
}

/** Polls GetQueryResults until the query is Complete, Failed, Cancelled or Timeout. */
export function useQueryResults(queryId: string | null): UseQueryResult<QueryResult, ApiError> {
  return useQuery<QueryResult, ApiError>({
    queryKey: insightsQueryKeys.results(queryId ?? ''),
    queryFn: () => insightsApi.getQueryResults(queryId ?? ''),
    enabled: queryId !== null,
    refetchInterval: (query) => {
      if (query.state.status === 'error') return false;
      const isFinished =
        query.state.status === 'success' && !isQueryRunning(query.state.data?.status);
      return isFinished ? false : QUERY_POLL_INTERVAL_MS;
    },
    // A finished query never changes, so it is not fetched again on focus or remount
    staleTime: Infinity,
    retry: false,
  });
}

/** Stops a running query; its results then report it Cancelled. */
export function useStopQuery(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: insightsApi.stopQuery,
    onSettled: async (_data, _error, queryId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: insightsQueryKeys.results(queryId) }),
        queryClient.invalidateQueries({ queryKey: insightsQueryKeys.history }),
      ]);
    },
  });
}

export function useQueryHistory(): UseQueryResult<QuerySummary[], ApiError> {
  return useQuery<QuerySummary[], ApiError>({
    queryKey: insightsQueryKeys.history,
    queryFn: insightsApi.listQueries,
  });
}
