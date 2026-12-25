import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { removeQueriesOnceUnused } from '../../../api/remove-queries-once-unused';
import type { SaveTagsInput } from '../apigateway-types';
import { usagePlansApi } from './usage-plans-api';
import type {
  ApiStageInput,
  CreateUsagePlanInput,
  UsagePlan,
  UsagePlanChanges,
  UsagePlanKey,
} from './usage-plans-types';

export const usagePlanKeys = {
  all: ['apigateway', 'usage-plans'] as const,
  detail: (usagePlanId: string) => ['apigateway', 'usage-plans', usagePlanId] as const,
  keys: (usagePlanId: string) => ['apigateway', 'usage-plans', usagePlanId, 'keys'] as const,
};

/** A key's page lists its plans, so plan changes refresh the keys too. */
const API_KEYS_KEY = ['apigateway', 'api-keys'] as const;

export function useUsagePlans(): UseQueryResult<UsagePlan[], ApiError> {
  return useQuery<UsagePlan[], ApiError>({
    queryKey: usagePlanKeys.all,
    queryFn: usagePlansApi.list,
  });
}

export function useUsagePlan(usagePlanId: string): UseQueryResult<UsagePlan, ApiError> {
  return useQuery<UsagePlan, ApiError>({
    queryKey: usagePlanKeys.detail(usagePlanId),
    queryFn: () => usagePlansApi.get(usagePlanId),
  });
}

export function useUsagePlanKeys(usagePlanId: string): UseQueryResult<UsagePlanKey[], ApiError> {
  return useQuery<UsagePlanKey[], ApiError>({
    queryKey: usagePlanKeys.keys(usagePlanId),
    queryFn: () => usagePlansApi.listKeys(usagePlanId),
  });
}

export function useCreateUsagePlan(): UseMutationResult<UsagePlan, ApiError, CreateUsagePlanInput> {
  const queryClient = useQueryClient();
  return useMutation<UsagePlan, ApiError, CreateUsagePlanInput>({
    mutationFn: usagePlansApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usagePlanKeys.all, exact: true }),
  });
}

/** Keeps the saved plan as the detail, and refreshes the lists that show it. */
function usePlanSaved(usagePlanId: string) {
  const queryClient = useQueryClient();
  return async (usagePlan: UsagePlan) => {
    queryClient.setQueryData(usagePlanKeys.detail(usagePlanId), usagePlan);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: usagePlanKeys.all, exact: true }),
      queryClient.invalidateQueries({ queryKey: API_KEYS_KEY }),
    ]);
  };
}

export function useUpdateUsagePlan(
  usagePlanId: string,
): UseMutationResult<UsagePlan, ApiError, UsagePlanChanges> {
  const queryClient = useQueryClient();
  const onSaved = usePlanSaved(usagePlanId);
  return useMutation<UsagePlan, ApiError, UsagePlanChanges>({
    mutationFn: (input) => usagePlansApi.update(usagePlanId, input),
    onSuccess: onSaved,
    // The form needs the stored plan after a refused save
    onError: () =>
      queryClient.invalidateQueries({ queryKey: usagePlanKeys.detail(usagePlanId), exact: true }),
  });
}

export function useAddApiStage(
  usagePlanId: string,
): UseMutationResult<UsagePlan, ApiError, ApiStageInput> {
  const onSaved = usePlanSaved(usagePlanId);
  return useMutation<UsagePlan, ApiError, ApiStageInput>({
    mutationFn: (apiStage) => usagePlansApi.addApiStage(usagePlanId, apiStage),
    onSuccess: onSaved,
  });
}

export function useRemoveApiStage(
  usagePlanId: string,
): UseMutationResult<UsagePlan, ApiError, ApiStageInput> {
  const onSaved = usePlanSaved(usagePlanId);
  return useMutation<UsagePlan, ApiError, ApiStageInput>({
    mutationFn: (apiStage) => usagePlansApi.removeApiStage(usagePlanId, apiStage),
    onSuccess: onSaved,
  });
}

export function useDeleteUsagePlan(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: usagePlansApi.remove,
    onSuccess: async (_result, usagePlanId) => {
      removeQueriesOnceUnused(queryClient, usagePlanKeys.detail(usagePlanId));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usagePlanKeys.all, exact: true }),
        queryClient.invalidateQueries({ queryKey: API_KEYS_KEY }),
      ]);
    },
  });
}

/** Which plan and key an add or remove is about. */
export interface UsagePlanKeyRef {
  usagePlanId: string;
  keyId: string;
}

/** Adding or removing a key changes the plan's keys and the key's plans. */
function useKeyMembershipChanged() {
  const queryClient = useQueryClient();
  return (_result: void, { usagePlanId }: UsagePlanKeyRef) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: usagePlanKeys.keys(usagePlanId) }),
      queryClient.invalidateQueries({ queryKey: API_KEYS_KEY }),
    ]);
}

export function useAddUsagePlanKey(): UseMutationResult<void, ApiError, UsagePlanKeyRef> {
  const onChanged = useKeyMembershipChanged();
  return useMutation<void, ApiError, UsagePlanKeyRef>({
    mutationFn: ({ usagePlanId, keyId }) => usagePlansApi.addKey(usagePlanId, keyId),
    onSuccess: onChanged,
  });
}

export function useRemoveUsagePlanKey(): UseMutationResult<void, ApiError, UsagePlanKeyRef> {
  const onChanged = useKeyMembershipChanged();
  return useMutation<void, ApiError, UsagePlanKeyRef>({
    mutationFn: ({ usagePlanId, keyId }) => usagePlansApi.removeKey(usagePlanId, keyId),
    onSuccess: onChanged,
  });
}

export function useSetUsagePlanTags(
  usagePlanId: string,
): UseMutationResult<void, ApiError, SaveTagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveTagsInput>({
    mutationFn: (input) => usagePlansApi.setTags(usagePlanId, input),
    // Also after a failure, which may have saved a part
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: usagePlanKeys.detail(usagePlanId), exact: true }),
  });
}
