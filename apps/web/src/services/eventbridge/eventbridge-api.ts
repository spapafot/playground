import { request } from '../../api/client';
import type {
  CreatedRule,
  CreateEventBusInput,
  CreateRuleInput,
  EventBusDetail,
  EventBusSummary,
  EventEntryInput,
  PutEventsResult,
  RuleDetail,
  RuleInput,
  RuleSummary,
  SnsTopicOption,
  TestEventPatternInput,
} from './eventbridge-types';

const EVENTBRIDGE_API_PATH = '/eventbridge';

function eventBusPath(eventBusName: string): string {
  return `${EVENTBRIDGE_API_PATH}/buses/${encodeURIComponent(eventBusName)}`;
}

function rulePath(eventBusName: string, ruleName: string): string {
  return `${eventBusPath(eventBusName)}/rules/${encodeURIComponent(ruleName)}`;
}

function isSnsTopicOption(value: unknown): value is SnsTopicOption {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    typeof value.name === 'string' &&
    'arn' in value &&
    typeof value.arn === 'string'
  );
}

export const eventbridgeApi = {
  listEventBuses: async (): Promise<EventBusSummary[]> => {
    const body = await request<{ eventBuses: EventBusSummary[] }>(`${EVENTBRIDGE_API_PATH}/buses`);
    return body.eventBuses;
  },

  getEventBus: async (eventBusName: string): Promise<EventBusDetail> => {
    const body = await request<{ eventBus: EventBusDetail }>(eventBusPath(eventBusName));
    return body.eventBus;
  },

  createEventBus: (input: CreateEventBusInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(`${EVENTBRIDGE_API_PATH}/buses`, { method: 'POST', body: input }),

  deleteEventBus: (eventBusName: string): Promise<void> =>
    request<void>(eventBusPath(eventBusName), { method: 'DELETE' }),

  /** Replaces the whole tag set; an empty object removes every tag. */
  setEventBusTags: (eventBusName: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${eventBusPath(eventBusName)}/tags`, { method: 'PUT', body: { tags } }),

  listRules: async (eventBusName: string): Promise<RuleSummary[]> => {
    const body = await request<{ rules: RuleSummary[] }>(`${eventBusPath(eventBusName)}/rules`);
    return body.rules;
  },

  getRule: async (eventBusName: string, ruleName: string): Promise<RuleDetail> => {
    const body = await request<{ rule: RuleDetail }>(rulePath(eventBusName, ruleName));
    return body.rule;
  },

  createRule: (eventBusName: string, input: CreateRuleInput): Promise<CreatedRule> =>
    request<CreatedRule>(`${eventBusPath(eventBusName)}/rules`, { method: 'POST', body: input }),

  updateRule: (
    eventBusName: string,
    ruleName: string,
    input: RuleInput,
  ): Promise<{ arn: string }> =>
    request<{ arn: string }>(rulePath(eventBusName, ruleName), { method: 'PUT', body: input }),

  /** Removes the rule's targets first, which the emulator requires. */
  deleteRule: (eventBusName: string, ruleName: string): Promise<void> =>
    request<void>(rulePath(eventBusName, ruleName), { method: 'DELETE' }),

  enableRule: (eventBusName: string, ruleName: string): Promise<void> =>
    request<void>(`${rulePath(eventBusName, ruleName)}/enable`, { method: 'POST' }),

  disableRule: (eventBusName: string, ruleName: string): Promise<void> =>
    request<void>(`${rulePath(eventBusName, ruleName)}/disable`, { method: 'POST' }),

  setRuleTags: (
    eventBusName: string,
    ruleName: string,
    tags: Record<string, string>,
  ): Promise<void> =>
    request<void>(`${rulePath(eventBusName, ruleName)}/tags`, { method: 'PUT', body: { tags } }),

  putEvents: (entries: EventEntryInput[]): Promise<PutEventsResult> =>
    request<PutEventsResult>(`${EVENTBRIDGE_API_PATH}/events`, {
      method: 'POST',
      body: { entries },
    }),

  testEventPattern: async (input: TestEventPatternInput): Promise<boolean> => {
    const body = await request<{ matches: boolean }>(`${EVENTBRIDGE_API_PATH}/test-event-pattern`, {
      method: 'POST',
      body: input,
    });
    return body.matches;
  },

  /**
   * The SNS module is built separately, so its response is checked here instead of trusted;
   * a shape this picker cannot read counts as a failure and the form falls back to an ARN.
   */
  listSnsTopics: async (): Promise<SnsTopicOption[]> => {
    const body = await request<unknown>('/sns/topics');
    const topics =
      typeof body === 'object' && body !== null && 'topics' in body ? body.topics : undefined;
    if (!Array.isArray(topics) || !topics.every(isSnsTopicOption)) {
      throw new Error('The SNS topic list has an unexpected shape.');
    }
    return topics.map((topic) => ({ name: topic.name, arn: topic.arn }));
  },
};
