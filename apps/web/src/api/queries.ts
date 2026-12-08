import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { apiClient, type ApiError } from './client';
import type { Bucket, Health, QueueDetail, QueueSummary, ServiceSummary } from './types';

const HEALTH_POLL_INTERVAL_MS = 5000;

export const queryKeys = {
  health: ['health'] as const,
  services: ['services'] as const,
  buckets: ['s3', 'buckets'] as const,
  queues: ['sqs', 'queues'] as const,
  queue: (name: string) => ['sqs', 'queues', name] as const,
  /** Under the queue's key, so the queue mutations that refresh it refresh the graphs too. */
  queueMetrics: (name: string, range: string) => ['sqs', 'queues', name, 'metrics', range] as const,
  queueSnsSubscriptions: (name: string) => ['sqs', 'queues', name, 'sns-subscriptions'] as const,
  queueLambdaTriggers: (name: string) => ['sqs', 'queues', name, 'lambda-triggers'] as const,
  /** SNS topics for the subscribe page, cached under SQS so the picker refreshes on its own. */
  snsTopicOptions: ['sqs', 'sns-topic-options'] as const,
};

export function useHealth(): UseQueryResult<Health, ApiError> {
  return useQuery<Health, ApiError>({
    queryKey: queryKeys.health,
    queryFn: apiClient.getHealth,
    refetchInterval: HEALTH_POLL_INTERVAL_MS,
  });
}

export function useServices(): UseQueryResult<ServiceSummary[], ApiError> {
  return useQuery<ServiceSummary[], ApiError>({
    queryKey: queryKeys.services,
    queryFn: apiClient.listServices,
  });
}

export function useBuckets(): UseQueryResult<Bucket[], ApiError> {
  return useQuery<Bucket[], ApiError>({
    queryKey: queryKeys.buckets,
    queryFn: apiClient.listBuckets,
  });
}

export function useQueues(): UseQueryResult<QueueSummary[], ApiError> {
  return useQuery<QueueSummary[], ApiError>({
    queryKey: queryKeys.queues,
    queryFn: () => apiClient.listQueues(),
  });
}

export function useQueue(name: string): UseQueryResult<QueueDetail, ApiError> {
  return useQuery<QueueDetail, ApiError>({
    queryKey: queryKeys.queue(name),
    queryFn: () => apiClient.getQueue(name),
  });
}

export type EmulatorConnectionState = 'checking' | 'connected' | 'disconnected';

export interface EmulatorConnection {
  state: EmulatorConnectionState;
  health: Health | undefined;
  /** Why the emulator is disconnected, when known. */
  reason: string | null;
}

/** Folds "API unreachable" and "API up but emulator down" into one connection state. */
export function useEmulatorConnection(): EmulatorConnection {
  const { data: health, error, isPending } = useHealth();
  if (isPending) {
    return { state: 'checking', health: undefined, reason: null };
  }
  if (error) {
    return { state: 'disconnected', health: undefined, reason: error.message };
  }
  return { state: health.status, health, reason: health.error };
}
