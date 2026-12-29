import {
  keepPreviousData,
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError, isNotFound } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { removeQueriesOnceUnused } from '../../api/remove-queries-once-unused';
import { expirationTime } from './parameter-policies';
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
  UpdatedParameter,
  UpdateParameterInput,
} from './ssm-types';

/**
 * TanStack Query keeps results, and what a mutation was called with, for minutes after the page is
 * left. Everything that can hold the plain text of a SecureString goes at once instead.
 */
const FORGET_WITH_PAGE = { gcTime: 0 } as const;
const INVALID_KEY_CODE = 'InvalidKeyId';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Parameter Store deletes an expired parameter some seconds after its time. */
const EXPIRED_POLL_INTERVAL_MS = 2000;
const EXPIRED_POLL_PERIOD_MS = 60_000;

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

/** When to look whether a parameter with an expiration is still there. */
export function expirationPollInterval(
  { policies }: Pick<ParameterDetail, 'policies'>,
  now = Date.now(),
): number | false {
  const expiresAt = expirationTime(policies);
  if (expiresAt === null) return false;
  const remaining = expiresAt - now;
  // No page is open for days, and a timer can't wait for months
  if (remaining > DAY_MS || remaining < -EXPIRED_POLL_PERIOD_MS) return false;
  return Math.max(remaining, EXPIRED_POLL_INTERVAL_MS);
}

export function useParameter(name: string): UseQueryResult<ParameterDetail, ApiError> {
  return useQuery<ParameterDetail, ApiError>({
    queryKey: ssmKeys.parameter(name),
    queryFn: () => ssmApi.getParameter(name),
    refetchInterval: ({ state }) =>
      state.data && !isNotFound(state.error) ? expirationPollInterval(state.data) : false,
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
    const { value } = await ssmApi.getDecryptedValue(name, parameter.version);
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

/** For a tab of the page: when the parameter is gone meanwhile, the page finds out too. */
function usePartOfParameter<Part>(
  name: string,
  queryKey: QueryKey,
  readPart: () => Promise<Part>,
): UseQueryResult<Part, ApiError> {
  const queryClient = useQueryClient();
  return useQuery<Part, ApiError>({
    queryKey,
    queryFn: async () => {
      try {
        return await readPart();
      } catch (error) {
        if (isNotFound(error)) {
          void queryClient.invalidateQueries({ queryKey: ssmKeys.parameter(name), exact: true });
        }
        throw error;
      }
    },
  });
}

export function useParameterHistory(name: string): UseQueryResult<ParameterVersion[], ApiError> {
  return usePartOfParameter(name, ssmKeys.history(name), () => ssmApi.getHistory(name));
}

export function useParameterTags(name: string): UseQueryResult<Record<string, string>, ApiError> {
  return usePartOfParameter(name, ssmKeys.tags(name), () => ssmApi.getTags(name));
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
  return useSsmMutation<UpdateParameterInput, UpdatedParameter>(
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
    onSuccess: ({ failure }, names) => {
      const goneNames = names.filter((name) => !failure?.names.includes(name));
      for (const name of goneNames) removeQueriesOnceUnused(queryClient, ssmKeys.parameter(name));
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
export function useDecryptValue({
  name,
  version,
}: Pick<ParameterDetail, 'name' | 'version'>): UseMutationResult<ParameterValue, ApiError, void> {
  return useMutation<ParameterValue, ApiError, void>({
    mutationFn: () => ssmApi.getDecryptedValue(name, version),
    ...FORGET_WITH_PAGE,
  });
}
