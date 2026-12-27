import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { lightsailQueryKeys, useLightsailMutation } from '../lightsail-queries';
import type { CertificateSummary } from '../lightsail-types';
import { domainsApi } from './domains-api';
import type {
  AliasTarget,
  CreateCertificateInput,
  CreateDomainInput,
  DomainEntryInput,
  DomainEntrySummary,
  DomainSummary,
} from './domains-types';

/** Load balancers and distributions change on the Networking page, so this is its own key. */
export const domainsQueryKeys = {
  aliasTargets: ['lightsail', 'dns-alias-targets'] as const,
};

export function useDomains(): UseQueryResult<DomainSummary[], ApiError> {
  return useQuery<DomainSummary[], ApiError>({
    queryKey: lightsailQueryKeys.domains,
    queryFn: domainsApi.listDomains,
  });
}

/** Pass enabled false while the zone is being deleted, so its page does not refetch a 404. */
export function useDomain(name: string, enabled = true): UseQueryResult<DomainSummary, ApiError> {
  return useQuery<DomainSummary, ApiError>({
    queryKey: lightsailQueryKeys.domain(name),
    queryFn: () => domainsApi.getDomain(name),
    enabled,
  });
}

export function useAliasTargets(): UseQueryResult<AliasTarget[], ApiError> {
  return useQuery<AliasTarget[], ApiError>({
    queryKey: domainsQueryKeys.aliasTargets,
    queryFn: domainsApi.listAliasTargets,
  });
}

export function useCreateDomain(): UseMutationResult<DomainSummary, ApiError, CreateDomainInput> {
  return useLightsailMutation(domainsApi.createDomain, [lightsailQueryKeys.domains], {
    changesCount: true,
  });
}

export function useDeleteDomain(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(domainsApi.deleteDomain, [lightsailQueryKeys.domains], {
    changesCount: true,
  });
}

// Record changes refresh the zone and the zone list, which shows record counts
export function useCreateDomainEntry(
  domainName: string,
): UseMutationResult<DomainEntrySummary, ApiError, DomainEntryInput> {
  return useLightsailMutation(
    (entry: DomainEntryInput) => domainsApi.createEntry(domainName, entry),
    [lightsailQueryKeys.domains],
  );
}

export interface UpdateDomainEntryVariables {
  entry: DomainEntryInput;
  /** The record that the form was opened with. */
  loaded: DomainEntrySummary;
}

export function useUpdateDomainEntry(
  domainName: string,
): UseMutationResult<void, ApiError, UpdateDomainEntryVariables> {
  return useLightsailMutation(
    ({ entry, loaded }: UpdateDomainEntryVariables) =>
      domainsApi.updateEntry(domainName, entry, loaded),
    [lightsailQueryKeys.domains],
  );
}

export function useDeleteDomainEntry(
  domainName: string,
): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    (entryId: string) => domainsApi.deleteEntry(domainName, entryId),
    [lightsailQueryKeys.domains],
  );
}

export function useCreateCertificate(): UseMutationResult<
  CertificateSummary,
  ApiError,
  CreateCertificateInput
> {
  return useLightsailMutation(domainsApi.createCertificate, [lightsailQueryKeys.certificates], {
    changesCount: true,
  });
}

export function useDeleteCertificate(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(domainsApi.deleteCertificate, [lightsailQueryKeys.certificates], {
    changesCount: true,
  });
}
