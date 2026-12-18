import { request } from '../../api/client';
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

/** API paths address topics and subscriptions by their URL-encoded ARN. */
export function topicApiPath(topicArn: string): string {
  return `/sns/topics/${encodeURIComponent(topicArn)}`;
}

export function subscriptionApiPath(subscriptionArn: string): string {
  return `/sns/subscriptions/${encodeURIComponent(subscriptionArn)}`;
}

export const snsApi = {
  listTopics: async (): Promise<TopicSummary[]> => {
    const body = await request<{ topics: TopicSummary[] }>('/sns/topics');
    return body.topics;
  },

  getTopic: async (topicArn: string): Promise<TopicDetail> => {
    const body = await request<{ topic: TopicDetail }>(topicApiPath(topicArn));
    return body.topic;
  },

  createTopic: (input: CreateTopicInput): Promise<CreatedResource> =>
    request<CreatedResource>('/sns/topics', { method: 'POST', body: input }),

  /** Changes only the attributes passed; each one is a separate SNS call. */
  updateTopic: (topicArn: string, attributes: Record<string, string>): Promise<void> =>
    request<void>(topicApiPath(topicArn), { method: 'PATCH', body: { attributes } }),

  /** Replaces the whole tag set of the topic; an empty object removes every tag. */
  setTopicTags: (topicArn: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${topicApiPath(topicArn)}/tags`, { method: 'PUT', body: { tags } }),

  deleteTopic: (topicArn: string): Promise<void> =>
    request<void>(topicApiPath(topicArn), { method: 'DELETE' }),

  listTopicSubscriptions: async (topicArn: string): Promise<SubscriptionSummary[]> => {
    const body = await request<{ subscriptions: SubscriptionSummary[] }>(
      `${topicApiPath(topicArn)}/subscriptions`,
    );
    return body.subscriptions;
  },

  listTopicIntegrations: async (topicArn: string): Promise<TopicIntegration[]> => {
    const body = await request<{ integrations: TopicIntegration[] }>(
      `${topicApiPath(topicArn)}/integrations`,
    );
    return body.integrations;
  },

  /** Creates the roles that let SNS write delivery logs, or finds the ones made before. */
  ensureDeliveryLoggingRoles: async (): Promise<DeliveryLoggingRoles> => {
    const body = await request<{ roles: DeliveryLoggingRoles }>('/sns/delivery-logging-roles', {
      method: 'POST',
      body: {},
    });
    return body.roles;
  },

  confirmSubscription: (topicArn: string, token: string): Promise<CreatedResource> =>
    request<CreatedResource>(`${topicApiPath(topicArn)}/confirm-subscription`, {
      method: 'POST',
      body: { token },
    }),

  publish: (topicArn: string, input: PublishInput): Promise<PublishedMessage> =>
    request<PublishedMessage>(`${topicApiPath(topicArn)}/publish`, {
      method: 'POST',
      body: input,
    }),

  listSubscriptions: async (): Promise<SubscriptionSummary[]> => {
    const body = await request<{ subscriptions: SubscriptionSummary[] }>('/sns/subscriptions');
    return body.subscriptions;
  },

  getSubscription: async (subscriptionArn: string): Promise<SubscriptionDetail> => {
    const body = await request<{ subscription: SubscriptionDetail }>(
      subscriptionApiPath(subscriptionArn),
    );
    return body.subscription;
  },

  createSubscription: (input: CreateSubscriptionInput): Promise<CreatedResource> =>
    request<CreatedResource>('/sns/subscriptions', { method: 'POST', body: input }),

  updateSubscription: (
    subscriptionArn: string,
    attributes: Record<string, string>,
  ): Promise<void> =>
    request<void>(subscriptionApiPath(subscriptionArn), {
      method: 'PATCH',
      body: { attributes },
    }),

  deleteSubscription: (subscriptionArn: string): Promise<void> =>
    request<void>(subscriptionApiPath(subscriptionArn), { method: 'DELETE' }),
};
