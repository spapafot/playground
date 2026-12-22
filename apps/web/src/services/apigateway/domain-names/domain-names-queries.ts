import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { removeQueriesOnceUnused } from '../../../api/remove-queries-once-unused';
import { domainNamesApi } from './domain-names-api';
import type {
  AcmCertificate,
  ApiMappingInput,
  CreateDomainNameInput,
  DomainKind,
  DomainNameDetail,
  DomainNameSummary,
  UpdateDomainNameInput,
} from './domain-names-types';

export const domainNameKeys = {
  all: ['apigateway', 'domain-names'] as const,
  certificates: ['apigateway', 'domain-names', 'certificates'] as const,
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

export function useAcmCertificates(): UseQueryResult<AcmCertificate[], ApiError> {
  return useQuery<AcmCertificate[], ApiError>({
    queryKey: domainNameKeys.certificates,
    queryFn: domainNamesApi.listCertificates,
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
  });
}

/** Private REST domain names only. */
export function useSetDomainNamePolicy(
  domainKey: string,
): UseMutationResult<DomainNameDetail, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<DomainNameDetail, ApiError, string>({
    mutationFn: (policy) => domainNamesApi.setPolicy(domainKey, policy),
    onSuccess: (domainName) => {
      queryClient.setQueryData(domainNameKeys.detail('rest', domainKey), domainName);
    },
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
}: DomainRef): UseMutationResult<void, ApiError, Record<string, string>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Record<string, string>>({
    mutationFn: (tags) => domainNamesApi.setTags(kind, domainKey, tags),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: domainNameKeys.detail(kind, domainKey),
        exact: true,
      }),
  });
}

export interface SaveMappingVariables {
  /** Absent for a new mapping. */
  mappingId?: string;
  input: ApiMappingInput;
}

export function useSaveApiMapping({
  kind,
  domainKey,
}: DomainRef): UseMutationResult<unknown, ApiError, SaveMappingVariables> {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, SaveMappingVariables>({
    mutationFn: ({ mappingId, input }) =>
      mappingId === undefined
        ? domainNamesApi.createMapping(kind, domainKey, input)
        : domainNamesApi.updateMapping(kind, domainKey, mappingId, input),
    onSuccess: () =>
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
