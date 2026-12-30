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
import { saveWithServiceRole } from '../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../components/service-role';
import { firehoseApi } from './firehose-api';
import type {
  CreateFirehoseStreamInput,
  FirehoseStream,
  FirehoseStreamDetails,
  SectionChange,
  StreamSectionName,
  TagMap,
} from './firehose-types';

export const FIREHOSE_SERVICE_ID = 'firehose';

const ACTIVE = 'ACTIVE';
const MOVING_STATES: ReadonlySet<string> = new Set(['CREATING', 'DELETING']);
const MOVING_ENCRYPTION_STATES: ReadonlySet<string> = new Set(['ENABLING', 'DISABLING']);
/** A stream is created or deleted in about three seconds in the emulator. */
const MOVING_POLL_MS = 1000;

export const firehoseKeys = {
  all: ['firehose'] as const,
  streams: ['firehose', 'streams'] as const,
  stream: (name: string) => ['firehose', 'stream', name] as const,
  /** Below the stream, so everything of a deleted stream goes away together. */
  metrics: (name: string, range: MetricTimeRangeId) =>
    ['firehose', 'stream', name, 'metrics', range] as const,
};

/** Whether the stream takes changes and records. */
export function isActive({ status }: Pick<FirehoseStream, 'status'>): boolean {
  return status === ACTIVE;
}

/** Firehose refuses it until a stream is created. One that failed can be deleted. */
export function isDeletable({ status }: Pick<FirehoseStream, 'status'>): boolean {
  return !MOVING_STATES.has(status);
}

export function isEncryptionMoving({ encryption }: Pick<FirehoseStream, 'encryption'>): boolean {
  return MOVING_ENCRYPTION_STATES.has(encryption.status);
}

export function useFirehoseStreams(): UseQueryResult<FirehoseStream[], ApiError> {
  return useQuery<FirehoseStream[], ApiError>({
    queryKey: firehoseKeys.streams,
    queryFn: firehoseApi.listFirehoseStreams,
    refetchInterval: ({ state }) =>
      state.data?.some(({ status }) => MOVING_STATES.has(status)) ? MOVING_POLL_MS : false,
  });
}

export function useFirehoseStream(name: string): UseQueryResult<FirehoseStreamDetails, ApiError> {
  return useQuery<FirehoseStreamDetails, ApiError>({
    queryKey: firehoseKeys.stream(name),
    queryFn: () => firehoseApi.getFirehoseStream(name),
    // A deleted stream answers with an error after its last state, which ends the reading
    refetchInterval: ({ state: { data, error } }) =>
      data && !error && (MOVING_STATES.has(data.status) || isEncryptionMoving(data))
        ? MOVING_POLL_MS
        : false,
  });
}

function refreshStreams(queryClient: QueryClient): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: firehoseKeys.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

interface CreateChange {
  role: ServiceRoleChoice;
  input: Omit<CreateFirehoseStreamInput, 'roleArn'>;
}

export function useCreateFirehoseStream(): UseMutationResult<unknown, ApiError, CreateChange> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, CreateChange>({
    mutationFn: ({ role, input }) =>
      saveWithServiceRole(role, FIREHOSE_SERVICE_ID, (roleArn) =>
        firehoseApi.createFirehoseStream({ ...input, roleArn }),
      ),
    onSuccess: () => refreshStreams(queryClient),
  });
}

export function useDeleteFirehoseStream(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: firehoseApi.deleteFirehoseStream,
    onSuccess: (_result, name) =>
      refreshAfterDelete(queryClient, firehoseKeys.stream(name), [
        firehoseKeys.all,
        queryKeys.services,
      ]),
  });
}

export function useSaveSection<Name extends StreamSectionName>(
  streamName: string,
  section: Name,
): UseMutationResult<void, ApiError, SectionChange<Name>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SectionChange<Name>>({
    mutationFn: (change) => firehoseApi.saveSection(streamName, section, change),
    // Also after a failure: the form then goes on with the state as it is now
    onSettled: () => queryClient.invalidateQueries({ queryKey: firehoseKeys.all }),
  });
}

export function useSaveServiceRole(
  streamName: string,
): UseMutationResult<void, ApiError, { role: ServiceRoleChoice; loaded: string | undefined }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { role: ServiceRoleChoice; loaded: string | undefined }>({
    mutationFn: ({ role, loaded }) =>
      saveWithServiceRole(role, FIREHOSE_SERVICE_ID, (roleArn) =>
        firehoseApi.saveSection(streamName, 'service-role', { value: roleArn, loaded }),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: firehoseKeys.all }),
  });
}

export function useSaveStreamTags(
  streamName: string,
): UseMutationResult<void, ApiError, { tags: TagMap; loaded: TagMap }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { tags: TagMap; loaded: TagMap }>({
    mutationFn: (change) => firehoseApi.saveTags(streamName, change),
    onSettled: () => queryClient.invalidateQueries({ queryKey: firehoseKeys.stream(streamName) }),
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
    queryKey: firehoseKeys.metrics(streamName, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await firehoseApi.getMetrics(streamName, window) };
    },
  });
}
