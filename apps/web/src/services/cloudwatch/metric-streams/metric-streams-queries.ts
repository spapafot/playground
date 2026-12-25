import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import type { TagsChange } from '../components/ManageTagsModal';
import { metricStreamsApi } from './metric-streams-api';
import type {
  CreateMetricStreamInput,
  MetricStreamDetail,
  MetricStreamEdit,
  MetricStreamSummary,
} from './metric-streams-types';

export const metricStreamsQueryKeys = {
  streams: ['cloudwatch', 'metric-streams'] as const,
  stream: (name: string) => ['cloudwatch', 'metric-streams', name] as const,
};

export function useMetricStreams(): UseQueryResult<MetricStreamSummary[], ApiError> {
  return useQuery<MetricStreamSummary[], ApiError>({
    queryKey: metricStreamsQueryKeys.streams,
    queryFn: metricStreamsApi.listStreams,
  });
}

export function useMetricStream(name: string): UseQueryResult<MetricStreamDetail, ApiError> {
  return useQuery<MetricStreamDetail, ApiError>({
    queryKey: metricStreamsQueryKeys.stream(name),
    queryFn: () => metricStreamsApi.getStream(name),
  });
}

/** Refreshes the list, the stream and the dashboard counts after a change. */
function useInvalidateStreams(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: metricStreamsQueryKeys.streams }),
      queryClient.invalidateQueries({ queryKey: queryKeys.services }),
    ]);
  };
}

export function useCreateMetricStream(): UseMutationResult<
  MetricStreamDetail,
  ApiError,
  CreateMetricStreamInput
> {
  const invalidate = useInvalidateStreams();
  return useMutation<MetricStreamDetail, ApiError, CreateMetricStreamInput>({
    mutationFn: metricStreamsApi.createStream,
    onSuccess: invalidate,
  });
}

export function useUpdateMetricStream(
  name: string,
): UseMutationResult<MetricStreamDetail, ApiError, MetricStreamEdit> {
  const invalidate = useInvalidateStreams();
  return useMutation<MetricStreamDetail, ApiError, MetricStreamEdit>({
    mutationFn: (edit) => metricStreamsApi.updateStream(name, edit),
    // Also after a failure: the stream may have changed elsewhere
    onSettled: invalidate,
  });
}

export function useDeleteMetricStream(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: metricStreamsApi.deleteStream,
    // Only the list is refreshed: the deleted stream's own page re-renders once before it
    // navigates away, and a removed or invalidated stream query would refetch into a 404 there
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: metricStreamsQueryKeys.streams, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useSetMetricStreamRunning(): UseMutationResult<
  void,
  ApiError,
  { name: string; running: boolean }
> {
  const invalidate = useInvalidateStreams();
  return useMutation<void, ApiError, { name: string; running: boolean }>({
    mutationFn: ({ name, running }) => metricStreamsApi.setRunning(name, running),
    onSuccess: invalidate,
  });
}

export function useSetMetricStreamTags(
  name: string,
): UseMutationResult<void, ApiError, TagsChange> {
  const invalidate = useInvalidateStreams();
  return useMutation<void, ApiError, TagsChange>({
    mutationFn: (change) => metricStreamsApi.setTags(name, change),
    onSettled: invalidate,
  });
}
