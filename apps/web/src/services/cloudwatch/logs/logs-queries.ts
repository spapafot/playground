import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { removeQueriesOnceUnused } from '../../../api/remove-queries-once-unused';
import type { TagsChange } from '../components/ManageTagsModal';
import { logsApi } from './logs-api';
import type {
  CreatedLogResource,
  CreateLogGroupInput,
  FilteredLogEventsPage,
  FilterLogEventsOptions,
  LogEventsPage,
  LogGroupDetail,
  LogGroupSummary,
  LogStreamPage,
  TimeRange,
} from './logs-types';

/** Events per request; the console loads log events in batches too. */
export const EVENTS_PAGE_SIZE = 100;

export const logsQueryKeys = {
  all: ['cloudwatch'] as const,
  /** Prefix of every log group query, including details, streams and events. */
  logGroups: ['cloudwatch', 'log-groups'] as const,
  logGroup: (name: string) => ['cloudwatch', 'log-groups', name] as const,
  /** Prefix of every stream list of a group, whatever the prefix search. */
  logStreams: (name: string) => ['cloudwatch', 'log-groups', name, 'streams'] as const,
  logStreamList: (name: string, prefix: string) =>
    ['cloudwatch', 'log-groups', name, 'streams', prefix] as const,
  streamEvents: (name: string, stream: string, range: TimeRange) =>
    ['cloudwatch', 'log-groups', name, 'stream-events', stream, range] as const,
  filteredEvents: (name: string, options: FilterLogEventsOptions) =>
    ['cloudwatch', 'log-groups', name, 'filtered-events', options] as const,
};

export interface BatchFailure {
  name: string;
  error: ApiError;
}

/** Outcome of an action applied to several resources one after the other. */
export interface BatchResult {
  succeededNames: string[];
  failures: BatchFailure[];
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Runs the action for each name in turn and reports which ones failed instead of stopping. */
async function runForEach(
  names: string[],
  action: (name: string) => Promise<void>,
): Promise<BatchResult> {
  const result: BatchResult = { succeededNames: [], failures: [] };
  for (const name of names) {
    try {
      await action(name);
      result.succeededNames.push(name);
    } catch (error) {
      result.failures.push({ name, error: toApiError(error) });
    }
  }
  return result;
}

async function invalidateLogGroup(queryClient: QueryClient, name: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: logsQueryKeys.logGroups, exact: true }),
    queryClient.invalidateQueries({ queryKey: logsQueryKeys.logGroup(name), exact: true }),
  ]);
}

export function useLogGroups(): UseQueryResult<LogGroupSummary[], ApiError> {
  return useQuery<LogGroupSummary[], ApiError>({
    queryKey: logsQueryKeys.logGroups,
    queryFn: logsApi.listLogGroups,
  });
}

export function useLogGroup(name: string): UseQueryResult<LogGroupDetail, ApiError> {
  return useQuery<LogGroupDetail, ApiError>({
    queryKey: logsQueryKeys.logGroup(name),
    queryFn: () => logsApi.getLogGroup(name),
  });
}

export function useCreateLogGroup(): UseMutationResult<
  CreatedLogResource,
  ApiError,
  CreateLogGroupInput
> {
  const queryClient = useQueryClient();
  return useMutation<CreatedLogResource, ApiError, CreateLogGroupInput>({
    mutationFn: logsApi.createLogGroup,
    // Also after a failure: the group may exist even though setting its retention failed.
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: logsQueryKeys.logGroups, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeleteLogGroups(): UseMutationResult<BatchResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult, ApiError, string[]>({
    mutationFn: (names) => runForEach(names, logsApi.deleteLogGroup),
    onSettled: async (result) => {
      // Refetching a deleted group's own queries would show a 404 on its page before the
      // page navigates away, so they are dropped once it did.
      for (const name of result?.succeededNames ?? []) {
        removeQueriesOnceUnused(queryClient, logsQueryKeys.logGroup(name));
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: logsQueryKeys.logGroups, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export interface RetentionChange {
  names: string[];
  /** Null is "Never expire". */
  retentionInDays: number | null;
}

export function useSetRetention(): UseMutationResult<BatchResult, ApiError, RetentionChange> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult, ApiError, RetentionChange>({
    mutationFn: ({ names, retentionInDays }) =>
      runForEach(names, (name) => logsApi.setRetention(name, retentionInDays)),
    onSettled: async (_result, _error, { names }) => {
      await Promise.all(names.map((name) => invalidateLogGroup(queryClient, name)));
    },
  });
}

export function useSetDeletionProtection(name: string): UseMutationResult<void, ApiError, boolean> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: (enabled) => logsApi.setDeletionProtection(name, enabled),
    onSettled: () => invalidateLogGroup(queryClient, name),
  });
}

export function useSetLogGroupTags(name: string): UseMutationResult<void, ApiError, TagsChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagsChange>({
    mutationFn: (change) => logsApi.setTags(name, change),
    onSettled: () => invalidateLogGroup(queryClient, name),
  });
}

/** Pages of 50 streams, most recent first; with a prefix, the server's prefix search. */
export function useLogStreams(
  name: string,
  prefix: string,
): UseInfiniteQueryResult<InfiniteData<LogStreamPage, string | undefined>, ApiError> {
  return useInfiniteQuery<
    LogStreamPage,
    ApiError,
    InfiniteData<LogStreamPage, string | undefined>,
    ReturnType<typeof logsQueryKeys.logStreamList>,
    string | undefined
  >({
    queryKey: logsQueryKeys.logStreamList(name, prefix),
    queryFn: ({ pageParam }) =>
      logsApi.listLogStreams(name, { nextToken: pageParam, prefix: prefix || undefined }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextToken ?? undefined,
  });
}

async function invalidateStreams(queryClient: QueryClient, name: string): Promise<void> {
  // Stored bytes and the dashboard do not change, but the stream list does.
  await queryClient.invalidateQueries({ queryKey: logsQueryKeys.logStreams(name) });
}

export function useCreateLogStream(
  name: string,
): UseMutationResult<CreatedLogResource, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<CreatedLogResource, ApiError, string>({
    mutationFn: (streamName) => logsApi.createLogStream(name, streamName),
    onSuccess: () => invalidateStreams(queryClient, name),
  });
}

export function useDeleteLogStreams(
  name: string,
): UseMutationResult<BatchResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<BatchResult, ApiError, string[]>({
    mutationFn: (streamNames) =>
      runForEach(streamNames, (streamName) => logsApi.deleteLogStream(name, streamName)),
    onSettled: () => invalidateStreams(queryClient, name),
  });
}

/**
 * GetLogEvents in both directions: the first page is the newest events (the tail of the
 * stream), earlier pages come from the backward token and later ones from the forward token.
 * The tokens always come back, so whether more events exist is judged from the page sizes.
 */
export function useStreamEvents(
  name: string,
  streamName: string,
  range: TimeRange,
): UseInfiniteQueryResult<InfiniteData<LogEventsPage, string | undefined>, ApiError> {
  return useInfiniteQuery<
    LogEventsPage,
    ApiError,
    InfiniteData<LogEventsPage, string | undefined>,
    ReturnType<typeof logsQueryKeys.streamEvents>,
    string | undefined
  >({
    queryKey: logsQueryKeys.streamEvents(name, streamName, range),
    queryFn: ({ pageParam }) =>
      logsApi.getLogEvents(name, streamName, {
        ...range,
        nextToken: pageParam,
        limit: EVENTS_PAGE_SIZE,
      }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextForwardToken ?? undefined,
    getPreviousPageParam: (firstPage) => firstPage.nextBackwardToken ?? undefined,
    // Loaded pages stay as they are until the user asks for more or refreshes.
    staleTime: Infinity,
  });
}

/** FilterLogEvents pages, oldest first, for one stream or the whole group. */
export function useFilteredEvents(
  name: string,
  options: FilterLogEventsOptions,
  enabled = true,
): UseInfiniteQueryResult<InfiniteData<FilteredLogEventsPage, string | undefined>, ApiError> {
  return useInfiniteQuery<
    FilteredLogEventsPage,
    ApiError,
    InfiniteData<FilteredLogEventsPage, string | undefined>,
    ReturnType<typeof logsQueryKeys.filteredEvents>,
    string | undefined
  >({
    queryKey: logsQueryKeys.filteredEvents(name, options),
    queryFn: ({ pageParam }) =>
      logsApi.filterLogEvents(name, { ...options, nextToken: pageParam, limit: EVENTS_PAGE_SIZE }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextToken ?? undefined,
    staleTime: Infinity,
    enabled,
  });
}
