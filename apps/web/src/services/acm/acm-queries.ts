import {
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError, isNotFound } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { removeQueriesOnceUnused } from '../../api/remove-queries-once-unused';
import { certificateOptionsQueryKey } from '../../components/certificate-options';
import { acmApi } from './acm-api';
import type {
  CertificateDetail,
  CertificateDomain,
  CertificateMaterial,
  CertificateRef,
  CertificateSummary,
  ImportCertificateInput,
  RequestCertificateInput,
  TagsInput,
} from './acm-types';

/** ACM looks at a new request, and at new records, within seconds. */
const NEW_REQUEST_MS = 60_000;
const NEW_REQUEST_POLL_INTERVAL_MS = 2000;
const WAITING_POLL_INTERVAL_MS = 15_000;

export const acmKeys = {
  certificates: ['acm', 'certificates'] as const,
  certificate: (certificateId: string) => ['acm', 'certificate', certificateId] as const,
  domains: (certificateId: string) => ['acm', 'domains', certificateId] as const,
  /** When this page last created records for the certificate. */
  recordsCreatedAt: (certificateId: string) =>
    ['acm', 'records-created-at', certificateId] as const,
};

/** What every change of a certificate refreshes, with the certificate selects of other pages. */
const SHARED_KEYS: readonly QueryKey[] = [
  acmKeys.certificates,
  certificateOptionsQueryKey,
  queryKeys.services,
];

/**
 * How often to ask about certificates that wait for their validation. ACM decides on most requests
 * within seconds, also after their records were created; else they wait for the user, up to 72 hours.
 */
export function validationPollInterval(
  certificates: ReadonlyArray<Pick<CertificateDetail, 'status' | 'createdAt'>>,
  now = Date.now(),
  recordsCreatedAt = 0,
): number | false {
  const waiting = certificates.filter(({ status }) => status === 'PENDING_VALIDATION');
  if (waiting.length === 0) return false;
  if (now - recordsCreatedAt < NEW_REQUEST_MS) return NEW_REQUEST_POLL_INTERVAL_MS;
  const hasNewRequest = waiting.some(
    ({ createdAt }) => createdAt !== null && now - Date.parse(createdAt) < NEW_REQUEST_MS,
  );
  return hasNewRequest ? NEW_REQUEST_POLL_INTERVAL_MS : WAITING_POLL_INTERVAL_MS;
}

export function useCertificates(): UseQueryResult<CertificateSummary[], ApiError> {
  return useQuery<CertificateSummary[], ApiError>({
    queryKey: acmKeys.certificates,
    queryFn: acmApi.listCertificates,
    refetchInterval: (query) => validationPollInterval(query.state.data ?? []),
  });
}

export function useCertificate(certificateId: string): UseQueryResult<CertificateDetail, ApiError> {
  const queryClient = useQueryClient();
  return useQuery<CertificateDetail, ApiError>({
    queryKey: acmKeys.certificate(certificateId),
    queryFn: () => acmApi.getCertificate(certificateId),
    // A deleted certificate leaves its last data behind, which would still wait for its validation
    refetchInterval: ({ state }) =>
      validationPollInterval(
        state.data && !isNotFound(state.error) ? [state.data] : [],
        Date.now(),
        queryClient.getQueryData<number>(acmKeys.recordsCreatedAt(certificateId)),
      ),
  });
}

/**
 * The ARNs of what uses each certificate, read anew when a dialog opens. A certificate is in the
 * map once ACM has answered, also when the answer is an error: ACM then decides on the deletion.
 */
export function useCertificateUsers(
  certificateIds: readonly string[],
): ReadonlyMap<string, readonly string[]> {
  const results = useQueries({
    queries: certificateIds.map((certificateId) => ({
      queryKey: acmKeys.certificate(certificateId),
      queryFn: () => acmApi.getCertificate(certificateId),
      refetchOnMount: 'always' as const,
    })),
  });
  return new Map(
    results.flatMap(({ data, isError, isFetchedAfterMount }, index) =>
      isFetchedAfterMount
        ? [[certificateIds[index] ?? '', isError ? [] : (data?.inUseBy ?? [])] as const]
        : [],
    ),
  );
}

function useRefresh(): (keys?: readonly QueryKey[]) => Promise<void> {
  const queryClient = useQueryClient();
  return async (keys = []) => {
    await Promise.all(
      [...SHARED_KEYS, ...keys].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  };
}

export function useRequestCertificate(): UseMutationResult<
  CertificateRef,
  ApiError,
  RequestCertificateInput
> {
  const refresh = useRefresh();
  return useMutation<CertificateRef, ApiError, RequestCertificateInput>({
    mutationFn: acmApi.requestCertificate,
    onSuccess: () => refresh(),
  });
}

/** Imports a certificate, or replaces the one of `certificateId`. Answers the certificate's ID. */
export function useImportCertificate(
  certificateId?: string,
): UseMutationResult<string, ApiError, ImportCertificateInput | CertificateMaterial> {
  const refresh = useRefresh();
  return useMutation<string, ApiError, ImportCertificateInput | CertificateMaterial>({
    mutationFn: async (input) => {
      if (certificateId === undefined) {
        return (await acmApi.importCertificate({ tags: {}, ...input })).id;
      }
      await acmApi.reimportCertificate(certificateId, input);
      return certificateId;
    },
    // The mutation holds the private key: it must be gone from the memory with the form
    gcTime: 0,
    onSuccess: () =>
      refresh(certificateId === undefined ? [] : [acmKeys.certificate(certificateId)]),
  });
}

/** Which domains Route 53 can take a record for, read anew when the page opens. */
export function useCertificateDomains(
  certificateId: string,
): UseQueryResult<CertificateDomain[], ApiError> {
  return useQuery<CertificateDomain[], ApiError>({
    queryKey: acmKeys.domains(certificateId),
    queryFn: () => acmApi.listDomains(certificateId),
    gcTime: 0,
  });
}

export function useCreateDnsRecords(
  certificateId: string,
): UseMutationResult<CertificateDomain['hostedZones'], ApiError, readonly string[]> {
  const queryClient = useQueryClient();
  return useMutation<CertificateDomain['hostedZones'], ApiError, readonly string[]>({
    mutationFn: (domainNames) => acmApi.createDnsRecords(certificateId, domainNames),
    onSuccess: () => {
      queryClient.setQueryData(acmKeys.recordsCreatedAt(certificateId), Date.now());
      return Promise.all(
        [acmKeys.certificate(certificateId), ['route53']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useSetCertificateTags(
  certificateId: string,
): UseMutationResult<void, ApiError, TagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagsInput>({
    mutationFn: (input) => acmApi.setTags(certificateId, input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: acmKeys.certificate(certificateId) }),
  });
}

export interface DeletionOutcome {
  deletedIds: string[];
  failures: Array<{ certificateId: string; error: ApiError }>;
}

/** Deletes each certificate on its own, so one that is in use does not keep the others. */
export function useDeleteCertificates(): UseMutationResult<
  DeletionOutcome,
  ApiError,
  readonly string[]
> {
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  return useMutation<DeletionOutcome, ApiError, readonly string[]>({
    mutationFn: async (certificateIds) => {
      const outcome: DeletionOutcome = { deletedIds: [], failures: [] };
      await Promise.all(
        certificateIds.map(async (certificateId) => {
          try {
            await acmApi.deleteCertificate(certificateId);
            outcome.deletedIds.push(certificateId);
          } catch (error) {
            if (!(error instanceof ApiError)) throw error;
            outcome.failures.push({ certificateId, error });
          }
        }),
      );
      return outcome;
    },
    onSuccess: ({ deletedIds, failures }) => {
      for (const certificateId of deletedIds) {
        removeQueriesOnceUnused(queryClient, acmKeys.certificate(certificateId));
      }
      return refresh(failures.map(({ certificateId }) => acmKeys.certificate(certificateId)));
    },
  });
}
