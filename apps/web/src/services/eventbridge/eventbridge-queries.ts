import {
  type QueryClient,
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { eventbridgeApi } from './eventbridge-api';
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
  RuleBatchResult,
  RuleDetail,
  RuleInput,
  RuleRef,
  RuleState,
  RuleSummary,
  TagsChange,
  TestEventPatternInput,
} from './eventbridge-types';

export const eventbridgeKeys = {
  all: ['eventbridge'] as const,
  eventBuses: ['eventbridge', 'event-buses'] as const,
  eventBus: (eventBusName: string) => ['eventbridge', 'event-buses', eventBusName] as const,
  allRules: ['eventbridge', 'rules'] as const,
  rules: (eventBusName: string) => ['eventbridge', 'rules', eventBusName] as const,
  rule: (eventBusName: string, ruleName: string) =>
    ['eventbridge', 'rules', eventBusName, ruleName] as const,
};

function startsWithKey(queryKey: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => queryKey[index] === part);
}

/**
 * Rule counts feed the bus pages and the dashboard, so every change refreshes all of them.
 * Keys of deleted resources are left alone: their pages are still mounted until they navigate
 * away, and a refetch would only answer 404.
 */
export async function invalidateEventBridge(
  queryClient: QueryClient,
  deletedKeys: QueryKey[] = [],
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: eventbridgeKeys.all,
      predicate: (query) =>
        !deletedKeys.some((deletedKey) => startsWithKey(query.queryKey, deletedKey)),
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

/**
 * Drops cached data of deleted resources. A page that still shows one keeps its query until it
 * navigates away; removing that query now would make the page fetch it again.
 */
function removeUnobservedQueries(queryClient: QueryClient, deletedKeys: QueryKey[]): void {
  for (const deletedKey of deletedKeys) {
    queryClient.removeQueries({
      queryKey: deletedKey,
      predicate: (query) => query.getObserversCount() === 0,
    });
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useEventBuses(): UseQueryResult<EventBusSummary[], ApiError> {
  return useQuery<EventBusSummary[], ApiError>({
    queryKey: eventbridgeKeys.eventBuses,
    queryFn: eventbridgeApi.listEventBuses,
  });
}

export function useEventBus(eventBusName: string): UseQueryResult<EventBusDetail, ApiError> {
  return useQuery<EventBusDetail, ApiError>({
    queryKey: eventbridgeKeys.eventBus(eventBusName),
    queryFn: () => eventbridgeApi.getEventBus(eventBusName),
  });
}

export function useRules(
  eventBusName: string,
  options: { enabled?: boolean } = {},
): UseQueryResult<RuleSummary[], ApiError> {
  return useQuery<RuleSummary[], ApiError>({
    queryKey: eventbridgeKeys.rules(eventBusName),
    queryFn: () => eventbridgeApi.listRules(eventBusName),
    enabled: options.enabled ?? true,
  });
}

export function useRule(
  eventBusName: string,
  ruleName: string,
): UseQueryResult<RuleDetail, ApiError> {
  return useQuery<RuleDetail, ApiError>({
    queryKey: eventbridgeKeys.rule(eventBusName, ruleName),
    queryFn: () => eventbridgeApi.getRule(eventBusName, ruleName),
  });
}

export function useCreateEventBus(): UseMutationResult<
  { arn: string },
  ApiError,
  CreateEventBusInput
> {
  const queryClient = useQueryClient();
  return useMutation<{ arn: string }, ApiError, CreateEventBusInput>({
    mutationFn: eventbridgeApi.createEventBus,
    onSuccess: () => invalidateEventBridge(queryClient),
  });
}

export function useUpdateEventBus(
  eventBusName: string,
): UseMutationResult<{ arn: string }, ApiError, EventBusEdit> {
  const queryClient = useQueryClient();
  return useMutation<{ arn: string }, ApiError, EventBusEdit>({
    mutationFn: (edit) => eventbridgeApi.updateEventBus(eventBusName, edit),
    // Also after a failure: a part of the changes can have stayed
    onSettled: () => invalidateEventBridge(queryClient),
  });
}

export function useSetEventBusPolicy(
  eventBusName: string,
): UseMutationResult<void, ApiError, EventBusPolicyEdit> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, EventBusPolicyEdit>({
    mutationFn: (edit) => eventbridgeApi.setEventBusPolicy(eventBusName, edit),
    // Also after a refusal: the page then takes over the new policy
    onSettled: () => invalidateEventBridge(queryClient),
  });
}

export function useDeleteEventBus(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: eventbridgeApi.deleteEventBus,
    onSuccess: async (_result, eventBusName) => {
      const deletedKeys = [
        eventbridgeKeys.eventBus(eventBusName),
        eventbridgeKeys.rules(eventBusName),
      ];
      removeUnobservedQueries(queryClient, deletedKeys);
      await invalidateEventBridge(queryClient, deletedKeys);
    },
  });
}

export function useSetEventBusTags(
  eventBusName: string,
): UseMutationResult<void, ApiError, TagsChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagsChange>({
    mutationFn: (change) => eventbridgeApi.setEventBusTags(eventBusName, change),
    onSuccess: () => invalidateEventBridge(queryClient),
  });
}

export interface RuleCreation {
  /** Part of each call because the wizard lets the user change the bus. */
  eventBusName: string;
  input: CreateRuleInput;
}

export function useCreateRule(): UseMutationResult<CreatedRule, ApiError, RuleCreation> {
  const queryClient = useQueryClient();
  return useMutation<CreatedRule, ApiError, RuleCreation>({
    mutationFn: ({ eventBusName, input }) => eventbridgeApi.createRule(eventBusName, input),
    onSuccess: () => invalidateEventBridge(queryClient),
  });
}

export interface RuleEdit {
  input: RuleInput;
  loaded: RuleInput;
}

export function useUpdateRule(
  eventBusName: string,
  ruleName: string,
): UseMutationResult<{ arn: string }, ApiError, RuleEdit> {
  const queryClient = useQueryClient();
  return useMutation<{ arn: string }, ApiError, RuleEdit>({
    mutationFn: ({ input, loaded }) =>
      eventbridgeApi.updateRule(eventBusName, ruleName, input, loaded),
    // Also after a failure: the rule may have been saved before its targets failed
    onSettled: () => invalidateEventBridge(queryClient),
  });
}

export function useSetRuleTags(
  eventBusName: string,
  ruleName: string,
): UseMutationResult<void, ApiError, TagsChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagsChange>({
    mutationFn: (change) => eventbridgeApi.setRuleTags(eventBusName, ruleName, change),
    onSuccess: () => invalidateEventBridge(queryClient),
  });
}

/** Runs the action for every rule; one failure does not stop the others. */
async function runForEachRule(
  rules: RuleRef[],
  action: (rule: RuleRef) => Promise<void>,
): Promise<RuleBatchResult> {
  const outcomes = await Promise.all(
    rules.map(async (rule) => {
      try {
        await action(rule);
        return { rule, message: null };
      } catch (error) {
        return { rule, message: errorMessage(error) };
      }
    }),
  );
  return {
    succeeded: outcomes.filter((outcome) => outcome.message === null).map(({ rule }) => rule),
    failed: outcomes.flatMap(({ rule, message }) => (message === null ? [] : [{ rule, message }])),
  };
}

export function useDeleteRules(): UseMutationResult<RuleBatchResult, ApiError, RuleRef[]> {
  const queryClient = useQueryClient();
  return useMutation<RuleBatchResult, ApiError, RuleRef[]>({
    mutationFn: (rules) =>
      runForEachRule(rules, (rule) => eventbridgeApi.deleteRule(rule.eventBusName, rule.name)),
    onSuccess: async (result) => {
      const deletedKeys = result.succeeded.map((rule) =>
        eventbridgeKeys.rule(rule.eventBusName, rule.name),
      );
      removeUnobservedQueries(queryClient, deletedKeys);
      await invalidateEventBridge(queryClient, deletedKeys);
    },
  });
}

export interface RuleStateChange {
  rules: RuleRef[];
  state: RuleState;
}

export function useSetRuleState(): UseMutationResult<RuleBatchResult, ApiError, RuleStateChange> {
  const queryClient = useQueryClient();
  return useMutation<RuleBatchResult, ApiError, RuleStateChange>({
    mutationFn: ({ rules, state }) =>
      runForEachRule(rules, (rule) =>
        state === 'ENABLED'
          ? eventbridgeApi.enableRule(rule.eventBusName, rule.name)
          : eventbridgeApi.disableRule(rule.eventBusName, rule.name),
      ),
    onSuccess: () => invalidateEventBridge(queryClient),
  });
}

export function usePutEvents(): UseMutationResult<PutEventsResult, ApiError, EventEntryInput[]> {
  return useMutation<PutEventsResult, ApiError, EventEntryInput[]>({
    mutationFn: eventbridgeApi.putEvents,
  });
}

export function useTestEventPattern(): UseMutationResult<boolean, ApiError, TestEventPatternInput> {
  return useMutation<boolean, ApiError, TestEventPatternInput>({
    mutationFn: eventbridgeApi.testEventPattern,
  });
}
