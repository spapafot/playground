import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { eventbridgeKeys } from '../../eventbridge/eventbridge-queries';
import { clusterApiPath } from '../clusters/clusters-api';
import { clustersQueryKeys } from '../clusters/clusters-queries';

/** Events arrive while tasks start and stop, so an open tab reads them again. */
const EVENTS_POLL_INTERVAL_MS = 10_000;

export interface EventCaptureRule {
  name: string;
  /** False for a rule with another use: turning off then only takes the log group from it. */
  isDeletedWhenOff: boolean;
}

export interface EventCapture {
  /** Events are saved only with both an enabled rule and the log group. */
  isOn: boolean;
  logGroupName: string;
  /** The rules that write the events; none while event capture is off. */
  rules: EventCaptureRule[];
}

export interface ClusterEvent {
  id: string;
  time: string | null;
  /** "Task State Change", "Service Action", "Deployment State Change" ... */
  eventType: string;
  resourceType: 'task' | 'service' | 'container-instance' | null;
  resourceName: string;
  status: string | null;
  reason: string | null;
}

export interface ClusterEventList {
  events: ClusterEvent[];
  /** Older events of the time range were left out. */
  isTruncated: boolean;
}

function eventCapturePath(cluster: string): string {
  return `${clusterApiPath(cluster)}/event-capture`;
}

function eventHistoryKey(cluster: string) {
  return [...clustersQueryKeys.cluster(cluster), 'event-history'] as const;
}

export function useEventCapture(cluster: string): UseQueryResult<EventCapture, ApiError> {
  return useQuery<EventCapture, ApiError>({
    queryKey: [...eventHistoryKey(cluster), 'capture'],
    queryFn: async () =>
      (await request<{ eventCapture: EventCapture }>(eventCapturePath(cluster))).eventCapture,
  });
}

export function useClusterEvents(
  cluster: string,
  rangeId: MetricTimeRangeId,
): UseQueryResult<ClusterEventList, ApiError> {
  return useQuery<ClusterEventList, ApiError>({
    queryKey: [...eventHistoryKey(cluster), 'events', rangeId],
    queryFn: () => {
      const startTime = metricTimeWindow(rangeId).startTime.getTime();
      return request<ClusterEventList>(`${clusterApiPath(cluster)}/events?startTime=${startTime}`);
    },
    placeholderData: keepPreviousData,
    refetchInterval: EVENTS_POLL_INTERVAL_MS,
  });
}

/** True turns event capture on, false off. The rule it makes or deletes is EventBridge's. */
export function useSetEventCapture(cluster: string): UseMutationResult<void, ApiError, boolean> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: async (isOn) => {
      await request<unknown>(eventCapturePath(cluster), { method: isOn ? 'PUT' : 'DELETE' });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: eventHistoryKey(cluster) }),
        queryClient.invalidateQueries({ queryKey: eventbridgeKeys.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}
