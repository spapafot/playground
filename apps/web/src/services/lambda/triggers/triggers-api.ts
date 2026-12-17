import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath, lambdaApi } from '../lambda-api';
import { lambdaQueryKeys, useEventSourceMappings } from '../lambda-queries';
import type {
  CreateEventSourceMappingInput,
  EventSourceMapping,
  UpdateEventSourceMappingInput,
} from '../lambda-types';
import type { ApiOption, CreatePushTriggerInput, PushTrigger, Trigger } from './trigger-types';

const MAPPINGS_PATH = '/lambda/event-source-mappings';
/** Mappings pass through Creating, Updating and Deleting; the lists follow them. */
const REFETCH_INTERVAL_MS = 2000;
const TRANSIENT_STATES = new Set(['Creating', 'Enabling', 'Disabling', 'Updating', 'Deleting']);

const mappingsKey = [...lambdaQueryKeys.all, 'event-source-mappings'] as const;
const pushTriggersKey = (functionName: string) =>
  [...lambdaQueryKeys.functionScope(functionName), 'push-triggers'] as const;

function refetchWhileTransient(mappings: EventSourceMapping[] | undefined): number | false {
  const isChanging = mappings?.some(({ state }) => TRANSIENT_STATES.has(state ?? ''));
  return isChanging ? REFETCH_INTERVAL_MS : false;
}

function usePushTriggers(functionName: string) {
  return useQuery<PushTrigger[], ApiError>({
    queryKey: pushTriggersKey(functionName),
    queryFn: async () =>
      (
        await request<{ pushTriggers: PushTrigger[] }>(
          `${functionApiPath(functionName)}/push-triggers`,
        )
      ).pushTriggers,
  });
}

/** Everything that invokes the function, for the Triggers tab and the overview diagram. */
export function useTriggers(functionName: string) {
  const mappings = useEventSourceMappings(functionName);
  const pushTriggers = usePushTriggers(functionName);
  const triggers: Trigger[] = [
    ...(pushTriggers.data ?? []).map((push) => ({ kind: 'push' as const, push })),
    ...(mappings.data ?? []).map((mapping) => ({ kind: 'mapping' as const, mapping })),
  ];
  return {
    triggers,
    error: mappings.error ?? pushTriggers.error,
    isPending: mappings.isPending || pushTriggers.isPending,
    isFetching: mappings.isFetching || pushTriggers.isFetching,
    refetch: () => Promise.all([mappings.refetch(), pushTriggers.refetch()]),
  };
}

/** The event source mappings of every function. */
export function useAllEventSourceMappings() {
  return useQuery<EventSourceMapping[], ApiError>({
    queryKey: mappingsKey,
    queryFn: async () =>
      (await request<{ eventSourceMappings: EventSourceMapping[] }>(MAPPINGS_PATH))
        .eventSourceMappings,
    refetchInterval: ({ state }) => refetchWhileTransient(state.data),
  });
}

/** One mapping with its filters, which the lists leave out when a KMS key encrypts them. */
export function useEventSourceMapping(uuid: string) {
  return useQuery<EventSourceMapping, ApiError>({
    queryKey: [...mappingsKey, uuid],
    queryFn: async () =>
      (
        await request<{ eventSourceMapping: EventSourceMapping }>(
          `${MAPPINGS_PATH}/${encodeURIComponent(uuid)}`,
        )
      ).eventSourceMapping,
    refetchInterval: ({ state }) => refetchWhileTransient(state.data && [state.data]),
  });
}

export function useApiOptions() {
  return useQuery<ApiOption[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'apis'],
    queryFn: async () => (await request<{ apis: ApiOption[] }>('/lambda/apis')).apis,
  });
}

/** Triggers show in the function's queries, the account's mappings and the pickers. */
function useInvalidateTriggers() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.all });
}

/** What Add trigger sends: which of the two APIs depends on the source. */
export type AddTriggerRequest =
  | { kind: 'mapping'; input: CreateEventSourceMappingInput }
  | { kind: 'push'; input: CreatePushTriggerInput };

export function useAddTrigger() {
  const invalidate = useInvalidateTriggers();
  return useMutation<void, ApiError, { functionName: string; trigger: AddTriggerRequest }>({
    mutationFn: async ({ functionName, trigger }) => {
      if (trigger.kind === 'mapping') {
        await lambdaApi.createEventSourceMapping(functionName, trigger.input);
        return;
      }
      await request<void>(`${functionApiPath(functionName)}/push-triggers`, {
        method: 'POST',
        body: trigger.input,
      });
    },
    onSettled: invalidate,
  });
}

export function useUpdateEventSourceMapping(uuid: string) {
  const invalidate = useInvalidateTriggers();
  return useMutation<EventSourceMapping, ApiError, UpdateEventSourceMappingInput>({
    mutationFn: (input) => lambdaApi.updateEventSourceMapping(uuid, input),
    onSuccess: invalidate,
  });
}

export function useDeleteEventSourceMapping() {
  const invalidate = useInvalidateTriggers();
  return useMutation<void, ApiError, string>({
    mutationFn: (uuid) => lambdaApi.deleteEventSourceMapping(uuid),
    onSuccess: invalidate,
  });
}

/** Removes the triggers one after the other and reports each failure with its reason. */
export function useRemoveTriggers(functionName: string) {
  const invalidate = useInvalidateTriggers();
  return useMutation<{ removedCount: number; failures: Error[] }, ApiError, Trigger[]>({
    mutationFn: async (triggers) => {
      const failures: Error[] = [];
      for (const trigger of triggers) {
        try {
          await (trigger.kind === 'mapping'
            ? lambdaApi.deleteEventSourceMapping(trigger.mapping.uuid)
            : request<void>(
                `${functionApiPath(functionName)}/push-triggers/${encodeURIComponent(trigger.push.id)}`,
                { method: 'DELETE' },
              ));
        } catch (error) {
          failures.push(error instanceof Error ? error : new Error(String(error)));
        }
      }
      return { removedCount: triggers.length - failures.length, failures };
    },
    onSettled: invalidate,
  });
}
