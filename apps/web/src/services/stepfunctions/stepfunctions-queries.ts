import {
  type InfiniteData,
  type QueryKey,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError, isNotFound } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { metricTimeWindow, type MetricTimeRangeId } from '../../components/metric-time-range';
import type { MetricsResult } from '../ec2/components/MetricsContainer';
import { type ExecutionsFilter, stepFunctionsApi } from './stepfunctions-api';
import type {
  Alias,
  CreateAliasInput,
  EventPage,
  ExecutionCounts,
  ExecutionDetail,
  ExecutionPage,
  ExecutionStateMachine,
  ExecutionStatus,
  StartedExecution,
  StartExecutionInput,
  StateMachineDetail,
  StateMachinesOfFunction,
  StateMachineSummary,
  StopExecutionInput,
  SyncExecution,
  TagsInput,
  UpdateAliasInput,
  Version,
  VersionDetail,
} from './stepfunctions-types';

const POLL_INTERVAL_MS = 2000;
/** The last event of an execution, unless a redrive takes it up again. */
const END_EVENT_PATTERN = /^Execution(?:Succeeded|Failed|Aborted|TimedOut)$/;

const ROOT = 'stepfunctions';

function machineKey(name: string): QueryKey {
  return [ROOT, 'state-machine', name];
}

function executionKey(name: string, executionName: string): QueryKey {
  return [...machineKey(name), 'execution', executionName];
}

export const stepFunctionsKeys = {
  stateMachines: [ROOT, 'state-machines'] as QueryKey,
  executionCounts: [ROOT, 'execution-counts'] as QueryKey,
  logGroupNames: [ROOT, 'log-group-names'] as QueryKey,
  /** Everything of one state machine. */
  machine: machineKey,
  detail: (name: string): QueryKey => [...machineKey(name), 'detail'],
  metrics: (name: string, range: MetricTimeRangeId): QueryKey => [
    ...machineKey(name),
    'metrics',
    range,
  ],
  versions: (name: string): QueryKey => [...machineKey(name), 'versions'],
  version: (name: string, version: string): QueryKey => [...machineKey(name), 'version', version],
  aliases: (name: string): QueryKey => [...machineKey(name), 'aliases'],
  alias: (name: string, aliasName: string): QueryKey => [...machineKey(name), 'alias', aliasName],
  executions: (name: string): QueryKey => [...machineKey(name), 'executions'],
  execution: executionKey,
};

export function isDeleting({ status }: Pick<StateMachineSummary, 'status'>): boolean {
  return status === 'DELETING';
}

export function isRunning({ status }: { status: string }): boolean {
  return status === 'RUNNING';
}

const REDRIVABLE_STATUSES: readonly string[] = [
  'FAILED',
  'TIMED_OUT',
  'ABORTED',
] satisfies ExecutionStatus[];

export function isRedrivable({ status }: { status: string }): boolean {
  return REDRIVABLE_STATUSES.includes(status);
}

/** A deleted state machine stays until its last execution has ended, so the list looks again. */
export function useStateMachines(): UseQueryResult<StateMachineSummary[], ApiError> {
  return useQuery<StateMachineSummary[], ApiError>({
    queryKey: stepFunctionsKeys.stateMachines,
    queryFn: stepFunctionsApi.listStateMachines,
    refetchInterval: ({ state }) => (state.data?.some(isDeleting) ? POLL_INTERVAL_MS : false),
  });
}

/** The state machines whose definition calls a Lambda function. */
export function useStateMachinesOfFunction(
  functionName: string,
): UseQueryResult<StateMachinesOfFunction, ApiError> {
  return useQuery<StateMachinesOfFunction, ApiError>({
    queryKey: [...stepFunctionsKeys.stateMachines, { functionName }],
    queryFn: () => stepFunctionsApi.listStateMachinesOfFunction(functionName),
  });
}

/** Reads the executions of every state machine, so only when the user asks for it. */
export function useExecutionCounts(isEnabled: boolean): UseQueryResult<ExecutionCounts, ApiError> {
  return useQuery<ExecutionCounts, ApiError>({
    queryKey: stepFunctionsKeys.executionCounts,
    queryFn: stepFunctionsApi.countExecutions,
    enabled: isEnabled,
  });
}

export function useStateMachine(name: string): UseQueryResult<StateMachineDetail, ApiError> {
  return useQuery<StateMachineDetail, ApiError>({
    queryKey: stepFunctionsKeys.detail(name),
    queryFn: () => stepFunctionsApi.getStateMachine(name),
    refetchInterval: ({ state }) =>
      state.data && isDeleting(state.data) && !isNotFound(state.error) ? POLL_INTERVAL_MS : false,
  });
}

export function useLogGroupNames(isEnabled: boolean): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: stepFunctionsKeys.logGroupNames,
    queryFn: stepFunctionsApi.listLogGroupNames,
    enabled: isEnabled,
  });
}

export function useStateMachineMetrics(
  name: string,
  range: MetricTimeRangeId,
): UseQueryResult<MetricsResult, ApiError> {
  return useQuery<MetricsResult, ApiError>({
    queryKey: stepFunctionsKeys.metrics(name, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await stepFunctionsApi.getMetrics(name, window) };
    },
  });
}

export function useVersions(name: string): UseQueryResult<Version[], ApiError> {
  return useQuery<Version[], ApiError>({
    queryKey: stepFunctionsKeys.versions(name),
    queryFn: () => stepFunctionsApi.listVersions(name),
  });
}

export function useVersion(name: string, version: string): UseQueryResult<VersionDetail, ApiError> {
  return useQuery<VersionDetail, ApiError>({
    queryKey: stepFunctionsKeys.version(name, version),
    queryFn: () => stepFunctionsApi.getVersion(name, version),
  });
}

export function useAliases(name: string): UseQueryResult<Alias[], ApiError> {
  return useQuery<Alias[], ApiError>({
    queryKey: stepFunctionsKeys.aliases(name),
    queryFn: () => stepFunctionsApi.listAliases(name),
  });
}

export function useAlias(name: string, aliasName: string): UseQueryResult<Alias, ApiError> {
  return useQuery<Alias, ApiError>({
    queryKey: stepFunctionsKeys.alias(name, aliasName),
    queryFn: () => stepFunctionsApi.getAlias(name, aliasName),
  });
}

type Pages<Page> = InfiniteData<Page, string | undefined>;

/** The newest executions first, in pages of up to 1,000. */
export function useExecutions(
  name: string,
  filter: ExecutionsFilter,
): UseInfiniteQueryResult<Pages<ExecutionPage>, ApiError> {
  const queryClient = useQueryClient();
  return useInfiniteQuery<
    ExecutionPage,
    ApiError,
    Pages<ExecutionPage>,
    QueryKey,
    string | undefined
  >({
    queryKey: [...stepFunctionsKeys.executions(name), filter],
    queryFn: async ({ pageParam }) => {
      try {
        return await stepFunctionsApi.listExecutions(name, filter, pageParam);
      } catch (error) {
        // The state machine was deleted meanwhile, which its page has to say
        if (isNotFound(error)) {
          void queryClient.invalidateQueries({ queryKey: stepFunctionsKeys.detail(name) });
        }
        throw error;
      }
    },
    initialPageParam: undefined,
    getNextPageParam: ({ nextToken }) => nextToken ?? undefined,
    refetchInterval: ({ state }) => {
      const pages = state.data?.pages ?? [];
      if (isNotFound(state.error)) return false;
      return pages.some(({ executions }) => executions.some(isRunning))
        ? POLL_INTERVAL_MS * pages.length
        : false;
    },
  });
}

export function useExecution(
  name: string,
  executionName: string,
): UseQueryResult<ExecutionDetail, ApiError> {
  return useQuery<ExecutionDetail, ApiError>({
    queryKey: [...executionKey(name, executionName), 'detail'],
    queryFn: () => stepFunctionsApi.getExecution(name, executionName),
    // The last data of an execution that is gone would still say that it runs
    refetchInterval: ({ state }) =>
      state.data && isRunning(state.data) && !isNotFound(state.error) ? POLL_INTERVAL_MS : false,
  });
}

export function useExecutionStateMachine(
  name: string,
  executionName: string,
): UseQueryResult<ExecutionStateMachine, ApiError> {
  return useQuery<ExecutionStateMachine, ApiError>({
    queryKey: [...executionKey(name, executionName), 'state-machine'],
    queryFn: () => stepFunctionsApi.getExecutionStateMachine(name, executionName),
  });
}

/** Whether the loaded events can still grow: the execution runs, or its last event is missing. */
function areEventsOpen(pages: readonly EventPage[], isExecutionRunning: boolean): boolean {
  if (isExecutionRunning) return true;
  const lastPage = pages.at(-1);
  if (!lastPage || lastPage.nextToken !== null) return false;
  return !END_EVENT_PATTERN.test(lastPage.events.at(-1)?.type ?? '');
}

/** The history of an execution from its start, in pages of 500 events. */
export function useExecutionEvents(
  name: string,
  executionName: string,
  isExecutionRunning: boolean,
): UseInfiniteQueryResult<Pages<EventPage>, ApiError> {
  return useInfiniteQuery<EventPage, ApiError, Pages<EventPage>, QueryKey, string | undefined>({
    queryKey: [...executionKey(name, executionName), 'events'],
    queryFn: ({ pageParam }) => stepFunctionsApi.listEvents(name, executionName, pageParam),
    initialPageParam: undefined,
    getNextPageParam: ({ nextToken }) => nextToken ?? undefined,
    refetchInterval: ({ state }) => {
      const pages = state.data?.pages ?? [];
      return pages.length > 0 && !state.error && areEventsOpen(pages, isExecutionRunning)
        ? POLL_INTERVAL_MS * pages.length
        : false;
    },
  });
}

/** Refreshes what the lists and the dashboard say, with the given queries of a state machine. */
export function useRefreshStateMachines(): (keys?: readonly QueryKey[]) => Promise<void> {
  const queryClient = useQueryClient();
  return async (keys = []) => {
    await Promise.all(
      [stepFunctionsKeys.stateMachines, queryKeys.services, ...keys].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
  };
}

export function useDeleteStateMachine(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: stepFunctionsApi.deleteStateMachine,
    onSuccess: (_result, name) =>
      refreshAfterDelete(queryClient, stepFunctionsKeys.machine(name), [
        stepFunctionsKeys.stateMachines,
        stepFunctionsKeys.executionCounts,
        queryKeys.services,
      ]),
  });
}

/** A change of one state machine, which refreshes everything that its pages show. */
function useMachineMutation<Variables, Result>(
  name: string,
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    // Also after a failure: a refused save means that something else changed the state machine
    onSettled: () => queryClient.invalidateQueries({ queryKey: stepFunctionsKeys.machine(name) }),
  });
}

export function useSetTags(name: string): UseMutationResult<void, ApiError, TagsInput> {
  return useMachineMutation(name, (input) => stepFunctionsApi.setTags(name, input));
}

export function usePublishVersion(
  name: string,
): UseMutationResult<Pick<Version, 'version'>, ApiError, string> {
  return useMachineMutation(name, (description) =>
    stepFunctionsApi.publishVersion(name, description),
  );
}

export function useDeleteVersion(name: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (version) => stepFunctionsApi.deleteVersion(name, version),
    onSuccess: (_result, version) =>
      refreshAfterDelete(queryClient, stepFunctionsKeys.version(name, version), [
        stepFunctionsKeys.versions(name),
      ]),
  });
}

export function useCreateAlias(
  name: string,
): UseMutationResult<unknown, ApiError, CreateAliasInput> {
  return useMachineMutation(name, (input) => stepFunctionsApi.createAlias(name, input));
}

export function useUpdateAlias(
  name: string,
  aliasName: string,
): UseMutationResult<void, ApiError, UpdateAliasInput> {
  return useMachineMutation(name, (input) => stepFunctionsApi.updateAlias(name, aliasName, input));
}

export function useDeleteAlias(name: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (aliasName) => stepFunctionsApi.deleteAlias(name, aliasName),
    onSuccess: (_result, aliasName) =>
      refreshAfterDelete(queryClient, stepFunctionsKeys.alias(name, aliasName), [
        stepFunctionsKeys.aliases(name),
      ]),
  });
}

/** What a started, stopped or redriven execution changes. */
function useExecutionMutation<Variables, Result>(
  name: string,
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: () =>
      Promise.all(
        [
          stepFunctionsKeys.executions(name),
          [...stepFunctionsKeys.machine(name), 'execution'],
          stepFunctionsKeys.versions(name),
          stepFunctionsKeys.executionCounts,
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });
}

export function useStartExecution(
  name: string,
): UseMutationResult<StartedExecution, ApiError, StartExecutionInput> {
  return useExecutionMutation(name, (input) => stepFunctionsApi.startExecution(name, input));
}

export function useStartSyncExecution(
  name: string,
): UseMutationResult<SyncExecution, ApiError, StartExecutionInput> {
  return useExecutionMutation(name, (input) => stepFunctionsApi.startSyncExecution(name, input));
}

/**
 * Runs an action for each execution, so one that is refused does not keep the others. The error
 * names those that failed.
 */
async function forEachExecution(
  executionNames: readonly string[],
  action: (executionName: string) => Promise<void>,
): Promise<void> {
  const failures: Array<{ executionName: string; error: ApiError }> = [];
  await Promise.all(
    executionNames.map(async (executionName) => {
      try {
        await action(executionName);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        failures.push({ executionName, error });
      }
    }),
  );
  const [first] = failures;
  if (!first) return;
  if (executionNames.length === 1) throw first.error;
  const messages = failures.map(
    ({ executionName, error }) => `Execution ${executionName}: ${error.message}`,
  );
  throw new ApiError(first.error.status, first.error.code, messages.join(' '));
}

export function useStopExecutions(
  name: string,
  executionNames: readonly string[],
): UseMutationResult<void, ApiError, StopExecutionInput> {
  return useExecutionMutation(name, (input) =>
    forEachExecution(executionNames, (executionName) =>
      stepFunctionsApi.stopExecution(name, executionName, input),
    ),
  );
}

export function useRedriveExecutions(
  name: string,
  executionNames: readonly string[],
): UseMutationResult<void, ApiError, void> {
  return useExecutionMutation(name, () =>
    forEachExecution(executionNames, (executionName) =>
      stepFunctionsApi.redriveExecution(name, executionName),
    ),
  );
}
