import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { apiClient, type ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import type { MetricSeries } from '../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../components/metric-time-range';
import type { CreateEventSourceMappingInput, EventSourceMapping } from '../lambda/lambda-types';
import {
  queueIntegrationsApi,
  type QueueSubscription,
  type TopicOption,
} from './queue-integrations-api';

/** The graphs' data and the window it covers, so the axis matches what was read. */
export interface QueueMetrics {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

/** The window is computed when the query runs, so every refetch moves it up to now. */
export function useQueueMetrics(
  queueName: string,
  range: MetricTimeRangeId,
): UseQueryResult<QueueMetrics, ApiError> {
  return useQuery<QueueMetrics, ApiError>({
    queryKey: queryKeys.queueMetrics(queueName, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await apiClient.getQueueMetrics(queueName, window) };
    },
  });
}

export function useQueueSubscriptions(
  queueName: string,
  queueArn: string,
): UseQueryResult<QueueSubscription[], ApiError> {
  return useQuery<QueueSubscription[], ApiError>({
    queryKey: queryKeys.queueSnsSubscriptions(queueName),
    queryFn: () => queueIntegrationsApi.listQueueSubscriptions(queueArn),
  });
}

export function useTopicOptions(): UseQueryResult<TopicOption[], ApiError> {
  return useQuery<TopicOption[], ApiError>({
    queryKey: queryKeys.snsTopicOptions,
    queryFn: queueIntegrationsApi.listTopics,
  });
}

export function useQueueLambdaTriggers(
  queueName: string,
  queueArn: string,
): UseQueryResult<EventSourceMapping[], ApiError> {
  return useQuery<EventSourceMapping[], ApiError>({
    queryKey: queryKeys.queueLambdaTriggers(queueName),
    queryFn: () => queueIntegrationsApi.listLambdaTriggers(queueArn),
  });
}

export function useSubscribeToTopic(
  queueName: string,
  queueArn: string,
): UseMutationResult<{ arn: string }, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<{ arn: string }, ApiError, string>({
    mutationFn: (topicArn) => queueIntegrationsApi.subscribeToTopic(topicArn, queueArn),
    // The subscription also changes the queue's access policy
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.queue(queueName) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export interface LambdaTriggerInput {
  functionName: string;
  input: CreateEventSourceMappingInput;
}

export function useCreateLambdaTrigger(
  queueName: string,
): UseMutationResult<EventSourceMapping, ApiError, LambdaTriggerInput> {
  const queryClient = useQueryClient();
  return useMutation<EventSourceMapping, ApiError, LambdaTriggerInput>({
    mutationFn: ({ functionName, input }) =>
      queueIntegrationsApi.createLambdaTrigger(functionName, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.queueLambdaTriggers(queueName) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}
