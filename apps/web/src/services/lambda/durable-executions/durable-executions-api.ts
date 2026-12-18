import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';

export interface DurableExecutionSummary {
  arn: string;
  name: string;
  status: string;
  version: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface DurableExecutionError {
  type: string | null;
  message: string | null;
  data: string | null;
  stackTrace: string[];
}

export interface DurableExecutionDetail extends DurableExecutionSummary {
  functionArn: string | null;
  input: string | null;
  result: string | null;
  error: DurableExecutionError | null;
  executionTimeout: number | null;
  retentionPeriodInDays: number | null;
}

export interface DurableExecutionEvent {
  eventId: number | null;
  eventType: string;
  subType: string | null;
  operationId: string | null;
  parentId: string | null;
  name: string | null;
  timestamp: string | null;
  input: string | null;
  result: string | null;
  error: DurableExecutionError | null;
  waitSeconds: number | null;
  scheduledEndAt: string | null;
  attempt: number | null;
}

/** Running executions change on their own, so open pages poll them. */
const RUNNING_POLL_MS = 5000;

const durableKeys = {
  scope: (functionName: string) =>
    [...lambdaQueryKeys.functionScope(functionName), 'durable-executions'] as const,
  list: (functionName: string, status: string) =>
    [...durableKeys.scope(functionName), 'list', status] as const,
  execution: (functionName: string, arn: string) =>
    [...durableKeys.scope(functionName), 'execution', arn] as const,
  history: (functionName: string, arn: string) =>
    [...durableKeys.scope(functionName), 'history', arn] as const,
};

function executionPath(functionName: string, arn: string): string {
  return `${functionApiPath(functionName)}/durable-executions/${encodeURIComponent(arn)}`;
}

export function isRunning(status: string | undefined): boolean {
  return status === 'RUNNING' || status === 'PAUSING' || status === 'PAUSED';
}

/** An empty status lists every execution; the API filters by one status at a time. */
export function useDurableExecutions(
  functionName: string,
  status: string,
): UseQueryResult<DurableExecutionSummary[], ApiError> {
  return useQuery<DurableExecutionSummary[], ApiError>({
    queryKey: durableKeys.list(functionName, status),
    queryFn: async () => {
      const query = status ? `?${new URLSearchParams({ status }).toString()}` : '';
      const body = await request<{ executions: DurableExecutionSummary[] }>(
        `${functionApiPath(functionName)}/durable-executions${query}`,
      );
      return body.executions;
    },
    refetchInterval: (query) =>
      query.state.data?.some((execution) => isRunning(execution.status)) ? RUNNING_POLL_MS : false,
  });
}

export function useDurableExecution(
  functionName: string,
  arn: string,
): UseQueryResult<DurableExecutionDetail, ApiError> {
  return useQuery<DurableExecutionDetail, ApiError>({
    queryKey: durableKeys.execution(functionName, arn),
    queryFn: async () =>
      (await request<{ execution: DurableExecutionDetail }>(executionPath(functionName, arn)))
        .execution,
    refetchInterval: (query) => (isRunning(query.state.data?.status) ? RUNNING_POLL_MS : false),
  });
}

export function useDurableExecutionHistory(
  functionName: string,
  arn: string,
  isExecutionRunning: boolean,
): UseQueryResult<DurableExecutionEvent[], ApiError> {
  return useQuery<DurableExecutionEvent[], ApiError>({
    queryKey: durableKeys.history(functionName, arn),
    queryFn: async () =>
      (
        await request<{ events: DurableExecutionEvent[] }>(
          `${executionPath(functionName, arn)}/history`,
        )
      ).events,
    refetchInterval: isExecutionRunning ? RUNNING_POLL_MS : false,
  });
}

export function useStopDurableExecution(
  functionName: string,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (arn) =>
      request<void>(`${executionPath(functionName, arn)}/stop`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: durableKeys.scope(functionName) }),
  });
}
