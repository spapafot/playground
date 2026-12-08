import { ApiError, request } from '../../api/client';
import type { CreateEventSourceMappingInput, EventSourceMapping } from '../lambda/lambda-types';

const UNEXPECTED_SHAPE_CODE = 'UNEXPECTED_RESPONSE';

/** An SNS topic the queue can subscribe to. */
export interface TopicOption {
  name: string;
  arn: string;
  type: 'Standard' | 'FIFO';
}

/** An SNS subscription as the SNS module lists it. */
export interface QueueSubscription {
  /** Null while a subscription waits for confirmation. */
  arn: string | null;
  topicArn: string;
  protocol: string;
  endpoint: string;
  status: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * The SNS and Lambda modules are separate, so their lists are checked rather than trusted: an
 * unexpected shape fails the tab with a clear message instead of breaking the page.
 */
function listUnder(body: unknown, key: string, isItem: (value: unknown) => boolean): unknown[] {
  const items = isRecord(body) ? body[key] : undefined;
  if (!Array.isArray(items) || !items.every(isItem)) {
    throw new ApiError(0, UNEXPECTED_SHAPE_CODE, `The ${key} list has an unexpected shape.`);
  }
  return items;
}

function isTopicOption(value: unknown): boolean {
  return isRecord(value) && typeof value.name === 'string' && typeof value.arn === 'string';
}

function isSubscription(value: unknown): boolean {
  return (
    isRecord(value) && typeof value.topicArn === 'string' && typeof value.endpoint === 'string'
  );
}

function isMapping(value: unknown): boolean {
  return isRecord(value) && typeof value.uuid === 'string';
}

export const queueIntegrationsApi = {
  listTopics: async (): Promise<TopicOption[]> => {
    const topics = listUnder(await request<unknown>('/sns/topics'), 'topics', isTopicOption);
    return (topics as TopicOption[]).map((topic) => ({
      name: topic.name,
      arn: topic.arn,
      type: topic.type === 'FIFO' ? 'FIFO' : 'Standard',
    }));
  },

  /** SNS can only list every subscription, so the queue's are picked out by endpoint. */
  listQueueSubscriptions: async (queueArn: string): Promise<QueueSubscription[]> => {
    const subscriptions = listUnder(
      await request<unknown>('/sns/subscriptions'),
      'subscriptions',
      isSubscription,
    ) as QueueSubscription[];
    return subscriptions.filter(
      (subscription) => subscription.protocol === 'sqs' && subscription.endpoint === queueArn,
    );
  },

  /**
   * allowQueueAccess makes the API add the queue policy statement that lets the topic send,
   * as the console does; without it SNS drops the messages silently.
   */
  subscribeToTopic: (topicArn: string, queueArn: string): Promise<{ arn: string }> =>
    request<{ arn: string }>('/sns/subscriptions', {
      method: 'POST',
      body: { topicArn, protocol: 'sqs', endpoint: queueArn, allowQueueAccess: true },
    }),

  listLambdaTriggers: async (queueArn: string): Promise<EventSourceMapping[]> => {
    const query = new URLSearchParams({ eventSourceArn: queueArn });
    const mappings = listUnder(
      await request<unknown>(`/lambda/event-source-mappings?${query.toString()}`),
      'eventSourceMappings',
      isMapping,
    );
    return mappings as EventSourceMapping[];
  },

  createLambdaTrigger: async (
    functionName: string,
    input: CreateEventSourceMappingInput,
  ): Promise<EventSourceMapping> => {
    const body = await request<{ eventSourceMapping: EventSourceMapping }>(
      `/lambda/functions/${encodeURIComponent(functionName)}/event-source-mappings`,
      { method: 'POST', body: input },
    );
    return body.eventSourceMapping;
  },
};
