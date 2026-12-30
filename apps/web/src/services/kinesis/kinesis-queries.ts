import {
  type QueryClient,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import type { MetricSeries } from '../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../components/metric-time-range';
import { kinesisApi } from './kinesis-api';
import type {
  CreateDataStreamInput,
  DataStream,
  DataStreamDetails,
  DataStreamListItem,
  PolicySubject,
  Shard,
  StreamConsumer,
  StreamLimits,
  StreamSettingName,
  StreamSettings,
  TagMap,
} from './kinesis-types';

const ACTIVE = 'ACTIVE';
/** A stream changes its state in less than a second in the emulator. */
const MOVING_POLL_MS = 1000;

export const kinesisKeys = {
  all: ['kinesis'] as const,
  streams: ['kinesis', 'streams'] as const,
  stream: (name: string) => ['kinesis', 'stream', name] as const,
  /** Below the stream, so everything of a deleted stream goes away together. */
  consumers: (name: string) => ['kinesis', 'stream', name, 'consumers'] as const,
  policy: ({ streamName, consumerId = '' }: PolicySubject) =>
    ['kinesis', 'stream', streamName, 'policy', consumerId] as const,
  /** With the number of open shards, so that a finished split or merge reads the list anew. */
  shards: ({ name, openShardCount }: Pick<DataStream, 'name' | 'openShardCount'>) =>
    ['kinesis', 'stream', name, 'shards', openShardCount] as const,
  metrics: (name: string, range: MetricTimeRangeId) =>
    ['kinesis', 'stream', name, 'metrics', range] as const,
  limits: ['kinesis', 'limits'] as const,
};

/** Whether the stream takes changes: Kinesis refuses them while it is still busy with one. */
export function isActive({ status }: { status: string | null }): boolean {
  return status === ACTIVE;
}

export function useDataStreams(): UseQueryResult<DataStreamListItem[], ApiError> {
  return useQuery<DataStreamListItem[], ApiError>({
    queryKey: kinesisKeys.streams,
    queryFn: kinesisApi.listDataStreams,
    refetchInterval: ({ state }) =>
      state.data?.some((stream) => !isActive(stream)) ? MOVING_POLL_MS : false,
  });
}

export function useDataStream(name: string): UseQueryResult<DataStreamDetails, ApiError> {
  return useQuery<DataStreamDetails, ApiError>({
    queryKey: kinesisKeys.stream(name),
    queryFn: () => kinesisApi.getDataStream(name),
    // A deleted stream answers with an error after its last state, which ends the reading
    refetchInterval: ({ state }) =>
      state.data && !state.error && !isActive(state.data) ? MOVING_POLL_MS : false,
  });
}

export function useStreamLimits(): UseQueryResult<StreamLimits, ApiError> {
  return useQuery<StreamLimits, ApiError>({
    queryKey: kinesisKeys.limits,
    queryFn: kinesisApi.getLimits,
  });
}

function refreshStreams(queryClient: QueryClient): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: kinesisKeys.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useCreateDataStream(): UseMutationResult<unknown, ApiError, CreateDataStreamInput> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, CreateDataStreamInput>({
    mutationFn: kinesisApi.createDataStream,
    onSuccess: () => refreshStreams(queryClient),
  });
}

export function useDeleteDataStream(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: kinesisApi.deleteDataStream,
    onSuccess: (_result, name) =>
      refreshAfterDelete(queryClient, kinesisKeys.stream(name), [
        kinesisKeys.all,
        queryKeys.services,
      ]),
  });
}

/** One setting with the value that its form was opened with. */
export interface SettingChange<Name extends StreamSettingName> {
  value: StreamSettings[Name];
  loaded: StreamSettings[Name];
}

export function useSaveSetting<Name extends StreamSettingName>(
  streamName: string,
  setting: Name,
): UseMutationResult<void, ApiError, SettingChange<Name>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SettingChange<Name>>({
    mutationFn: (change) => kinesisApi.saveSetting(streamName, setting, change),
    // Also after a failure: the form then goes on with the state as it is now
    onSettled: () => queryClient.invalidateQueries({ queryKey: kinesisKeys.all }),
  });
}

export function useSaveStreamTags(
  streamName: string,
): UseMutationResult<void, ApiError, { tags: TagMap; loaded: TagMap }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { tags: TagMap; loaded: TagMap }>({
    mutationFn: (change) => kinesisApi.saveTags(streamName, change),
    onSettled: () => queryClient.invalidateQueries({ queryKey: kinesisKeys.stream(streamName) }),
  });
}

export function useSharingPolicy(subject: PolicySubject): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: kinesisKeys.policy(subject),
    queryFn: () => kinesisApi.getPolicy(subject),
  });
}

export function useSaveSharingPolicy(
  subject: PolicySubject,
): UseMutationResult<void, ApiError, { policy: string; loaded: string | null }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { policy: string; loaded: string | null }>({
    mutationFn: (change) => kinesisApi.savePolicy(subject, change),
    onSettled: () => queryClient.invalidateQueries({ queryKey: kinesisKeys.all }),
  });
}

export function useDeleteSharingPolicy(
  subject: PolicySubject,
): UseMutationResult<void, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => kinesisApi.deletePolicy(subject),
    onSettled: () => queryClient.invalidateQueries({ queryKey: kinesisKeys.all }),
  });
}

export function useStreamConsumers(streamName: string): UseQueryResult<StreamConsumer[], ApiError> {
  return useQuery<StreamConsumer[], ApiError>({
    queryKey: kinesisKeys.consumers(streamName),
    queryFn: () => kinesisApi.listConsumers(streamName),
    refetchInterval: ({ state }) =>
      state.data?.some((consumer) => !isActive(consumer)) ? MOVING_POLL_MS : false,
  });
}

export function useRegisterConsumer(
  streamName: string,
): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, string>({
    mutationFn: (name) => kinesisApi.registerConsumer(streamName, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kinesisKeys.all }),
  });
}

export function useDeregisterConsumer(
  streamName: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (consumerId) => kinesisApi.deregisterConsumer(streamName, consumerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kinesisKeys.all }),
  });
}

export function useShards(
  stream: Pick<DataStream, 'name' | 'openShardCount'>,
): UseQueryResult<Shard[], ApiError> {
  return useQuery<Shard[], ApiError>({
    queryKey: kinesisKeys.shards(stream),
    queryFn: () => kinesisApi.listShards(stream.name),
  });
}

/** The graphs' data and the window it covers, so the axis matches what was read. */
export interface StreamMetrics {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

export function useStreamMetrics(
  streamName: string,
  range: MetricTimeRangeId,
): UseQueryResult<StreamMetrics, ApiError> {
  return useQuery<StreamMetrics, ApiError>({
    queryKey: kinesisKeys.metrics(streamName, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await kinesisApi.getMetrics(streamName, window) };
    },
  });
}
