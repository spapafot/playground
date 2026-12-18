import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { snsApi } from './sns-api';
import type {
  CreatedResource,
  CreateSubscriptionInput,
  CreateTopicInput,
  DeliveryLoggingRoles,
  PublishedMessage,
  PublishInput,
  SubscriptionDetail,
  SubscriptionSummary,
  TopicDetail,
  TopicIntegration,
  TopicSummary,
} from './sns-types';

const REPLAY_POLL_INTERVAL_MS = 2000;
const ACTIVE_REPLAY_STATUSES = new Set(['Pending', 'Replaying']);

export const snsQueryKeys = {
  all: ['sns'] as const,
  /** Prefix of every topic query, including details and their subscriptions. */
  topics: ['sns', 'topics'] as const,
  topic: (topicArn: string) => ['sns', 'topics', topicArn] as const,
  topicSubscriptions: (topicArn: string) => ['sns', 'topics', topicArn, 'subscriptions'] as const,
  topicIntegrations: (topicArn: string) => ['sns', 'topics', topicArn, 'integrations'] as const,
  /** Prefix of every subscription query, including details. */
  subscriptions: ['sns', 'subscriptions'] as const,
  subscription: (subscriptionArn: string) => ['sns', 'subscriptions', subscriptionArn] as const,
};

export function useTopics(): UseQueryResult<TopicSummary[], ApiError> {
  return useQuery<TopicSummary[], ApiError>({
    queryKey: snsQueryKeys.topics,
    queryFn: snsApi.listTopics,
  });
}

export function useTopic(topicArn: string): UseQueryResult<TopicDetail, ApiError> {
  return useQuery<TopicDetail, ApiError>({
    queryKey: snsQueryKeys.topic(topicArn),
    queryFn: () => snsApi.getTopic(topicArn),
  });
}

export function useTopicSubscriptions(
  topicArn: string,
): UseQueryResult<SubscriptionSummary[], ApiError> {
  return useQuery<SubscriptionSummary[], ApiError>({
    queryKey: snsQueryKeys.topicSubscriptions(topicArn),
    queryFn: () => snsApi.listTopicSubscriptions(topicArn),
  });
}

export function useTopicIntegrations(
  topicArn: string,
): UseQueryResult<TopicIntegration[], ApiError> {
  return useQuery<TopicIntegration[], ApiError>({
    queryKey: snsQueryKeys.topicIntegrations(topicArn),
    queryFn: () => snsApi.listTopicIntegrations(topicArn),
  });
}

export function useSubscriptions(): UseQueryResult<SubscriptionSummary[], ApiError> {
  return useQuery<SubscriptionSummary[], ApiError>({
    queryKey: snsQueryKeys.subscriptions,
    queryFn: snsApi.listSubscriptions,
  });
}

export function useSubscription(
  subscriptionArn: string,
): UseQueryResult<SubscriptionDetail, ApiError> {
  return useQuery<SubscriptionDetail, ApiError>({
    queryKey: snsQueryKeys.subscription(subscriptionArn),
    queryFn: () => snsApi.getSubscription(subscriptionArn),
    // A replay changes the status by itself, so the page follows it until it ends
    refetchInterval: ({ state }) =>
      ACTIVE_REPLAY_STATUSES.has(state.data?.replayStatus ?? '') ? REPLAY_POLL_INTERVAL_MS : false,
  });
}

export function useCreateTopic(): UseMutationResult<CreatedResource, ApiError, CreateTopicInput> {
  const queryClient = useQueryClient();
  return useMutation<CreatedResource, ApiError, CreateTopicInput>({
    mutationFn: snsApi.createTopic,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: snsQueryKeys.topics }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useEnsureDeliveryLoggingRoles(): UseMutationResult<
  DeliveryLoggingRoles,
  ApiError,
  void
> {
  return useMutation<DeliveryLoggingRoles, ApiError, void>({
    mutationFn: snsApi.ensureDeliveryLoggingRoles,
  });
}

export interface TopicUpdate {
  /** Only the attributes that changed; may be empty. */
  attributes: Record<string, string>;
  /** The complete new tag set. Leave out when the tags did not change. */
  tags?: Record<string, string>;
}

export function useUpdateTopic(topicArn: string): UseMutationResult<void, ApiError, TopicUpdate> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TopicUpdate>({
    mutationFn: async ({ attributes, tags }) => {
      if (Object.keys(attributes).length > 0) {
        await snsApi.updateTopic(topicArn, attributes);
      }
      if (tags) {
        await snsApi.setTopicTags(topicArn, tags);
      }
    },
    // Also after a failure: some attributes may have been saved before a later one failed.
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: snsQueryKeys.topics }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeleteTopic(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: snsApi.deleteTopic,
    onSuccess: async () => {
      // Exact match for topics: refetching the deleted topic's own queries would show a 404
      // on the detail page before it navigates away. Its subscriptions are gone too.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: snsQueryKeys.topics, exact: true }),
        queryClient.invalidateQueries({ queryKey: snsQueryKeys.subscriptions }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function usePublishMessage(
  topicArn: string,
): UseMutationResult<PublishedMessage, ApiError, PublishInput> {
  const queryClient = useQueryClient();
  return useMutation<PublishedMessage, ApiError, PublishInput>({
    mutationFn: (input) => snsApi.publish(topicArn, input),
    // Delivered messages change the SQS queue counts.
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.queues }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

async function invalidateAfterSubscriptionChange(
  queryClient: ReturnType<typeof useQueryClient>,
): Promise<void> {
  // Topic queries hold the subscription counts and the per-topic subscription lists.
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: snsQueryKeys.subscriptions, exact: true }),
    queryClient.invalidateQueries({ queryKey: snsQueryKeys.topics }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useCreateSubscription(): UseMutationResult<
  CreatedResource,
  ApiError,
  CreateSubscriptionInput
> {
  const queryClient = useQueryClient();
  return useMutation<CreatedResource, ApiError, CreateSubscriptionInput>({
    mutationFn: snsApi.createSubscription,
    onSuccess: () => invalidateAfterSubscriptionChange(queryClient),
  });
}

export interface SubscriptionConfirmation {
  topicArn: string;
  token: string;
}

export function useConfirmSubscription(): UseMutationResult<
  CreatedResource,
  ApiError,
  SubscriptionConfirmation
> {
  const queryClient = useQueryClient();
  return useMutation<CreatedResource, ApiError, SubscriptionConfirmation>({
    mutationFn: ({ topicArn, token }) => snsApi.confirmSubscription(topicArn, token),
    onSuccess: () => invalidateAfterSubscriptionChange(queryClient),
  });
}

export function useUpdateSubscription(
  subscriptionArn: string,
): UseMutationResult<void, ApiError, Record<string, string>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Record<string, string>>({
    mutationFn: async (attributes) => {
      if (Object.keys(attributes).length > 0) {
        await snsApi.updateSubscription(subscriptionArn, attributes);
      }
    },
    onSettled: async () => {
      await Promise.all([
        invalidateAfterSubscriptionChange(queryClient),
        queryClient.invalidateQueries({ queryKey: snsQueryKeys.subscription(subscriptionArn) }),
      ]);
    },
  });
}

export interface DeleteSubscriptionsResult {
  deletedArns: string[];
  failures: { arn: string; error: ApiError }[];
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/** Deletes each subscription in turn and reports which ones failed instead of stopping. */
export function useDeleteSubscriptions(): UseMutationResult<
  DeleteSubscriptionsResult,
  ApiError,
  string[]
> {
  const queryClient = useQueryClient();
  return useMutation<DeleteSubscriptionsResult, ApiError, string[]>({
    mutationFn: async (subscriptionArns) => {
      const result: DeleteSubscriptionsResult = { deletedArns: [], failures: [] };
      for (const arn of subscriptionArns) {
        try {
          await snsApi.deleteSubscription(arn);
          result.deletedArns.push(arn);
        } catch (error) {
          result.failures.push({ arn, error: toApiError(error) });
        }
      }
      return result;
    },
    onSettled: () => invalidateAfterSubscriptionChange(queryClient),
  });
}
