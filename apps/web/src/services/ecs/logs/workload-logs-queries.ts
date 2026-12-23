import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { serviceApiPath, taskApiPath } from '../clusters/clusters-api';
import { clustersQueryKeys } from '../clusters/clusters-queries';

const EVENTS_PAGE_SIZE = 100;

export interface WorkloadLogEvent {
  id: string;
  timestamp: string;
  message: string;
  containerName: string;
  taskId: string;
  logGroupName: string;
  logStreamName: string;
}

export interface WorkloadLogsPage {
  events: WorkloadLogEvent[];
  nextToken: string | null;
}

/** The task or the service whose container logs a tab shows. */
export type LogsWorkload =
  { cluster: string; taskId: string } | { cluster: string; serviceName: string };

export interface WorkloadLogsFilter {
  /** Null reads every container that logs to CloudWatch. */
  containerName: string | null;
  filterPattern: string;
  startTime: number | null;
}

export function workloadLogsPath(
  workload: LogsWorkload,
  filter: WorkloadLogsFilter,
  nextToken?: string,
): string {
  const path =
    'taskId' in workload
      ? taskApiPath(workload.cluster, workload.taskId)
      : serviceApiPath(workload.cluster, workload.serviceName);
  const query = new URLSearchParams({ limit: String(EVENTS_PAGE_SIZE) });
  if (filter.containerName) query.set('containerName', filter.containerName);
  if (filter.filterPattern) query.set('filterPattern', filter.filterPattern);
  if (filter.startTime !== null) query.set('startTime', String(filter.startTime));
  if (nextToken) query.set('nextToken', nextToken);
  return `${path}/logs?${query.toString()}`;
}

/** The log events of a task or a service, oldest first, a page at a time. */
export function useWorkloadLogs(
  workload: LogsWorkload,
  filter: WorkloadLogsFilter,
): UseInfiniteQueryResult<InfiniteData<WorkloadLogsPage>, ApiError> {
  return useInfiniteQuery<
    WorkloadLogsPage,
    ApiError,
    InfiniteData<WorkloadLogsPage>,
    readonly unknown[],
    string | undefined
  >({
    queryKey: [...clustersQueryKeys.cluster(workload.cluster), 'logs', workload, filter],
    queryFn: ({ pageParam }) =>
      request<WorkloadLogsPage>(workloadLogsPath(workload, filter, pageParam)),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextToken ?? undefined,
  });
}
