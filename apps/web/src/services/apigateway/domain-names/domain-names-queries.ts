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
import { domainNamesApi } from './domain-names-api';
import type {
  ApiMappingChanges,
  ApiMappingInput,
  CreateDomainNameInput,
  DomainKind,
  DomainNameDetail,
  DomainNameSummary,
  SavePolicyInput,
  UpdateDomainNameInput,
} from './domain-names-types';

export const domainNameKeys = {
  all: ['apigateway', 'domain-names'] as const,
  detail: (kind: DomainKind, domainKey: string) =>
    ['apigateway', 'domain-names', kind, domainKey] as const,
};

export interface DomainRef {
  kind: DomainKind;
  domainKey: string;
}

export function useDomainNames(): UseQueryResult<DomainNameSummary[], ApiError> {
  return useQuery<DomainNameSummary[], ApiError>({
    queryKey: domainNameKeys.all,
    queryFn: domainNamesApi.list,
  });
}

export function useDomainName({
  kind,
  domainKey,
}: DomainRef): UseQueryResult<DomainNameDetail, ApiError> {
  return useQuery<DomainNameDetail, ApiError>({
    queryKey: domainNameKeys.detail(kind, domainKey),
    queryFn: () => domainNamesApi.get(kind, domainKey),
  });
}

export function useCreateDomainName(): UseMutationResult<
  DomainNameSummary,
  ApiError,
  CreateDomainNameInput
> {
  const queryClient = useQueryClient();
  return useMutation<DomainNameSummary, ApiError, CreateDomainNameInput>({
    mutationFn: domainNamesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: domainNameKeys.all, exact: true }),
  });
}

export function useUpdateDomainName({
  kind,
  domainKey,
}: DomainRef): UseMutationResult<DomainNameDetail, ApiError, UpdateDomainNameInput> {
  const queryClient = useQueryClient();
  return useMutation<DomainNameDetail, ApiError, UpdateDomainNameInput>({
    mutationFn: (input) => domainNamesApi.update(kind, domainKey, input),
    onSuccess: async (domainName) => {
      queryClient.setQueryData(domainNameKeys.detail(kind, domainKey), domainName);
      await queryClient.invalidateQueries({ queryKey: domainNameKeys.all, exact: true });
    },
    // The form needs the stored domain name after a refused save
    onError: () =>
      queryClient.invalidateQueries({ queryKey: domainNameKeys.detail(kind, domainKey) }),
  });
}

/** Private REST domain names only. */
export function useSetDomainNamePolicy(
  domainKey: string,
): UseMutationResult<DomainNameDetail, ApiError, SavePolicyInput> {
  const queryClient = useQueryClient();
  return useMutation<DomainNameDetail, ApiError, SavePolicyInput>({
    mutationFn: (input) => domainNamesApi.setPolicy(domainKey, input),
    onSuccess: (domainName) => {
      queryClient.setQueryData(domainNameKeys.detail('rest', domainKey), domainName);
    },
    // The dialog needs the stored policy after a refused save
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: domainNameKeys.detail('rest', domainKey),
        exact: true,
      }),
  });
}

export function useDeleteDomainName(): UseMutationResult<void, ApiError, DomainRef> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, DomainRef>({
    mutationFn: ({ kind, domainKey }) => domainNamesApi.remove(kind, domainKey),
    onSuccess: async (_result, { kind, domainKey }) => {
      removeQueriesOnceUnused(queryClient, domainNameKeys.detail(kind, domainKey));
      await queryClient.invalidateQueries({ queryKey: domainNameKeys.all, exact: true });
    },
  });
}

export function useSetDomainNameTags({
  kind,
  domainKey,
}: DomainRef): UseMutationResult<void, ApiError, SaveTagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveTagsInput>({
    mutationFn: (input) => domainNamesApi.setTags(kind, domainKey, input),
    // Also after a failure, which may have saved a part
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: domainNameKeys.detail(kind, domainKey),
        exact: true,
      }),
  });
}

export type SaveMappingVariables =
  | { mappingId?: undefined; input: ApiMappingInput }
  | { mappingId: string; input: ApiMappingChanges };

export function useSaveApiMapping({
  kind,
  domainKey,
}: DomainRef): UseMutationResult<unknown, ApiError, SaveMappingVariables> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, SaveMappingVariables>({
    mutationFn: (save) =>
      save.mappingId === undefined
        ? domainNamesApi.createMapping(kind, domainKey, save.input)
        : domainNamesApi.updateMapping(kind, domainKey, save.mappingId, save.input),
    // The dialog needs the stored mapping after a refused save
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: domainNameKeys.detail(kind, domainKey),
        exact: true,
      }),
  });
}

export function useDeleteApiMapping({
  kind,
  domainKey,
}: DomainRef): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (mappingId) => domainNamesApi.removeMapping(kind, domainKey, mappingId),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: domainNameKeys.detail(kind, domainKey),
        exact: true,
      }),
  });
}
