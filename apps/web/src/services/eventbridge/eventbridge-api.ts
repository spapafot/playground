import { request } from '../../api/client';
import type {
  CreatedRule,
  CreateEventBusInput,
  CreateRuleInput,
  EventBusDetail,
  EventBusEdit,
  EventBusPolicyEdit,
  EventBusSummary,
  EventEntryInput,
  PutEventsResult,
  RuleDetail,
  RuleInput,
  RuleSummary,
  TagsChange,
  TestEventPatternInput,
} from './eventbridge-types';

const EVENTBRIDGE_API_PATH = '/eventbridge';

function eventBusPath(eventBusName: string): string {
  return `${EVENTBRIDGE_API_PATH}/buses/${encodeURIComponent(eventBusName)}`;
}

function rulePath(eventBusName: string, ruleName: string): string {
  return `${eventBusPath(eventBusName)}/rules/${encodeURIComponent(ruleName)}`;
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

  updateEventBus: (
    eventBusName: string,
    { settings, loaded }: EventBusEdit,
  ): Promise<{ arn: string }> =>
    request<{ arn: string }>(eventBusPath(eventBusName), {
      method: 'PUT',
      body: { ...settings, loaded },
    }),

  setEventBusPolicy: (
    eventBusName: string,
    { policy, loaded }: EventBusPolicyEdit,
  ): Promise<void> => {
    const path = `${eventBusPath(eventBusName)}/policy`;
    return policy === null
      ? request<void>(path, { method: 'DELETE', body: { loaded } })
      : request<void>(path, { method: 'PUT', body: { policy, loaded } });
  },

  deleteEventBus: (eventBusName: string): Promise<void> =>
    request<void>(eventBusPath(eventBusName), { method: 'DELETE' }),

  setEventBusTags: (eventBusName: string, change: TagsChange): Promise<void> =>
    request<void>(`${eventBusPath(eventBusName)}/tags`, { method: 'PUT', body: change }),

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

  /** Saves what changed since `loaded`, the rule as the form was opened with it. */
  updateRule: (
    eventBusName: string,
    ruleName: string,
    input: RuleInput,
    loaded: RuleInput,
  ): Promise<{ arn: string }> =>
    request<{ arn: string }>(rulePath(eventBusName, ruleName), {
      method: 'PUT',
      body: { ...input, loaded },
    }),

  /** Removes the rule's targets first, which the emulator requires. */
  deleteRule: (eventBusName: string, ruleName: string): Promise<void> =>
    request<void>(rulePath(eventBusName, ruleName), { method: 'DELETE' }),

  enableRule: (eventBusName: string, ruleName: string): Promise<void> =>
    request<void>(`${rulePath(eventBusName, ruleName)}/enable`, { method: 'POST' }),

  disableRule: (eventBusName: string, ruleName: string): Promise<void> =>
    request<void>(`${rulePath(eventBusName, ruleName)}/disable`, { method: 'POST' }),

  setRuleTags: (eventBusName: string, ruleName: string, change: TagsChange): Promise<void> =>
    request<void>(`${rulePath(eventBusName, ruleName)}/tags`, { method: 'PUT', body: change }),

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
};
