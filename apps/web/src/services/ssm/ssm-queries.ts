import {
  keepPreviousData,
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { removeQueriesOnceUnused } from '../../api/remove-queries-once-unused';
import { ssmApi } from './ssm-api';
import type {
  CreateParameterInput,
  DeletedParameters,
  LabelsChange,
  ParameterDetail,
  ParameterFilter,
  ParameterStoreSettings,
  ParameterSummary,
  ParameterValue,
  ParameterVersion,
  SavedParameter,
  TagsChange,
  UpdateParameterInput,
} from './ssm-types';

/**
 * TanStack Query keeps results, and what a mutation was called with, for minutes after the page is
 * left. Everything that can hold the plain text of a SecureString goes at once instead.
 */
const FORGET_WITH_PAGE = { gcTime: 0 } as const;
const INVALID_KEY_CODE = 'InvalidKeyId';

export const ssmKeys = {
  all: ['ssm'] as const,
  /** Prefix of the list with every filter. */
  parameterLists: ['ssm', 'parameters'] as const,
  parameters: (filters: readonly ParameterFilter[]) => ['ssm', 'parameters', filters] as const,
  /** Prefix of everything about one parameter. */
  parameter: (name: string) => ['ssm', 'parameter', name] as const,
  editState: (name: string) => ['ssm', 'parameter', name, 'edit'] as const,
  history: (name: string) => ['ssm', 'parameter', name, 'history'] as const,
  tags: (name: string) => ['ssm', 'parameter', name, 'tags'] as const,
  publicServices: ['ssm', 'public-services'] as const,
  publicParameters: (service: string) => ['ssm', 'public-parameters', service] as const,
  settings: ['ssm', 'settings'] as const,
};

/** Shows the last rows until those of a new filter are there. */
export function useParameters(
  filters: readonly ParameterFilter[],
): UseQueryResult<ParameterSummary[], ApiError> {
  return useQuery<ParameterSummary[], ApiError>({
    queryKey: ssmKeys.parameters(filters),
    queryFn: () => ssmApi.listParameters(filters),
    placeholderData: keepPreviousData,
  });
}

export function useParameter(name: string): UseQueryResult<ParameterDetail, ApiError> {
  return useQuery<ParameterDetail, ApiError>({
    queryKey: ssmKeys.parameter(name),
    queryFn: () => ssmApi.getParameter(name),
  });
}

/** What the edit form opens with. */
export interface ParameterEditState {
  parameter: ParameterDetail;
  /** In plain text, empty when it could not be decrypted. */
  value: string;
  /** Why the value of a SecureString could not be read, for example as its key is disabled. */
  decryptionError: string | null;
}

async function readEditState(name: string): Promise<ParameterEditState> {
  const parameter = await ssmApi.getParameter(name);
  if (parameter.value !== null) {
    return { parameter, value: parameter.value, decryptionError: null };
  }
  try {
    const { value } = await ssmApi.getDecryptedValue(name);
    return { parameter, value, decryptionError: null };
  } catch (error) {
    // A new value and another key can still be saved
    if (error instanceof ApiError && error.code === INVALID_KEY_CODE) {
      return { parameter, value: '', decryptionError: error.message };
    }
    throw error;
  }
}

export function useParameterEditState(name: string): UseQueryResult<ParameterEditState, ApiError> {
  return useQuery<ParameterEditState, ApiError>({
    queryKey: ssmKeys.editState(name),
    queryFn: () => readEditState(name),
    ...FORGET_WITH_PAGE,
  });
}

export function useParameterHistory(name: string): UseQueryResult<ParameterVersion[], ApiError> {
  return useQuery<ParameterVersion[], ApiError>({
    queryKey: ssmKeys.history(name),
    queryFn: () => ssmApi.getHistory(name),
  });
}

export function useParameterTags(name: string): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: ssmKeys.tags(name),
    queryFn: () => ssmApi.getTags(name),
  });
}

export function usePublicServices(): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: ssmKeys.publicServices,
    queryFn: ssmApi.listPublicServices,
  });
}

/** A service can have hundreds of parameters, so nothing loads before one is chosen. */
export function usePublicParameters(
  service: string | null,
): UseQueryResult<ParameterSummary[], ApiError> {
  return useQuery<ParameterSummary[], ApiError>({
    queryKey: ssmKeys.publicParameters(service ?? ''),
    queryFn: () => ssmApi.listPublicParameters(service ?? ''),
    enabled: service !== null,
  });
}

export function useParameterStoreSettings(): UseQueryResult<ParameterStoreSettings, ApiError> {
  return useQuery<ParameterStoreSettings, ApiError>({
    queryKey: ssmKeys.settings,
    queryFn: ssmApi.getSettings,
  });
}

/** Refreshes the queries also after a refusal, as something may have changed elsewhere. */
function useSsmMutation<Variables, Result = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
  changedKeys: readonly QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: async () => {
      await Promise.all(changedKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    ...FORGET_WITH_PAGE,
  });
}

export function useCreateParameter() {
  return useSsmMutation<CreateParameterInput, SavedParameter>(ssmApi.createParameter, [
    ssmKeys.parameterLists,
    queryKeys.services,
  ]);
}

export function useUpdateParameter(name: string) {
  return useSsmMutation<UpdateParameterInput, SavedParameter>(
    (input) => ssmApi.updateParameter(name, input),
    [ssmKeys.parameterLists, ssmKeys.parameter(name)],
  );
}

export function useSetLabels(name: string) {
  return useSsmMutation<LabelsChange & { version: number }>(
    ({ version, ...change }) => ssmApi.setLabels(name, version, change),
    [ssmKeys.history(name)],
  );
}

export function useSetTags(name: string) {
  return useSsmMutation<TagsChange>(
    (change) => ssmApi.setTags(name, change),
    // The list can be filtered by tag
    [ssmKeys.parameterLists, ssmKeys.tags(name)],
  );
}

export function useUpdateSettings() {
  return useSsmMutation<Partial<ParameterStoreSettings>>(ssmApi.updateSettings, [ssmKeys.settings]);
}

export function useDeleteParameters(): UseMutationResult<DeletedParameters, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<DeletedParameters, ApiError, string[]>({
    mutationFn: ssmApi.deleteParameters,
    onSuccess: (_deletion, names) => {
      for (const name of names) removeQueriesOnceUnused(queryClient, ssmKeys.parameter(name));
    },
    onSettled: async () => {
      await Promise.all(
        [ssmKeys.parameterLists, queryKeys.services].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

/**
 * Decrypts the value only when asked. A mutation, so that the plain text lives with the component
 * that asked for it: reset() hides it again.
 */
export function useDecryptValue(name: string): UseMutationResult<ParameterValue, ApiError, void> {
  return useMutation<ParameterValue, ApiError, void>({
    mutationFn: () => ssmApi.getDecryptedValue(name),
    ...FORGET_WITH_PAGE,
  });
}
