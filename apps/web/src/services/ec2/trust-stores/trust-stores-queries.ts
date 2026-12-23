import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { downloadTextFile } from '../../../utils/download-text-file';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import {
  trustStoresApi,
  type PemFile,
  type TrustStoreAssociation,
  type TrustStoreRevocation,
  type TrustStoreSummary,
} from './trust-stores-api';

/** A trust store is CREATING for about half a second on the emulator. */
export const CREATING_POLL_INTERVAL_MS = 1000;
const CREATING_STATUS = 'CREATING';

export const trustStoreQueryKeys = {
  list: ec2QueryKeys.area('trust-stores'),
  detail: (name: string) => ec2QueryKeys.resource('trust-stores', name),
  associations: (name: string) => [...trustStoreQueryKeys.detail(name), 'associations'] as const,
  revocations: (name: string) => [...trustStoreQueryKeys.detail(name), 'revocations'] as const,
  tags: (name: string) => [...trustStoreQueryKeys.detail(name), 'tags'] as const,
};

function isCreating(trustStore: Pick<TrustStoreSummary, 'status'> | undefined): boolean {
  return trustStore?.status === CREATING_STATUS;
}

export function useTrustStores(): UseQueryResult<TrustStoreSummary[], ApiError> {
  return useQuery<TrustStoreSummary[], ApiError>({
    queryKey: trustStoreQueryKeys.list,
    queryFn: trustStoresApi.listTrustStores,
    refetchInterval: (query) =>
      query.state.data?.some(isCreating) ? CREATING_POLL_INTERVAL_MS : false,
  });
}

export function useTrustStore(name: string): UseQueryResult<TrustStoreSummary, ApiError> {
  return useQuery<TrustStoreSummary, ApiError>({
    queryKey: trustStoreQueryKeys.detail(name),
    queryFn: () => trustStoresApi.getTrustStore(name),
    refetchInterval: (query) => (isCreating(query.state.data) ? CREATING_POLL_INTERVAL_MS : false),
  });
}

export function useTrustStoreAssociations(
  name: string,
): UseQueryResult<TrustStoreAssociation[], ApiError> {
  return useQuery<TrustStoreAssociation[], ApiError>({
    queryKey: trustStoreQueryKeys.associations(name),
    queryFn: () => trustStoresApi.listAssociations(name),
  });
}

export function useTrustStoreRevocations(
  name: string,
): UseQueryResult<TrustStoreRevocation[], ApiError> {
  return useQuery<TrustStoreRevocation[], ApiError>({
    queryKey: trustStoreQueryKeys.revocations(name),
    queryFn: () => trustStoresApi.listRevocations(name),
  });
}

export function useTrustStoreTags(name: string): UseQueryResult<Ec2Tag[], ApiError> {
  return useQuery<Ec2Tag[], ApiError>({
    queryKey: trustStoreQueryKeys.tags(name),
    queryFn: () => trustStoresApi.getTags(name),
  });
}

/** Any trust store change; refreshes the trust stores and the dashboard counts. */
export function useTrustStoreMutation<Variables, Result = unknown>(
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSuccess: () => invalidateEc2Areas(queryClient, ['trust-stores']),
  });
}

const PEM_MIME_TYPE = 'application/x-pem-file';

/** Reads a PEM file through the API and hands it to the browser to save. */
export function useDownloadPemFile(): UseMutationResult<PemFile, ApiError, () => Promise<PemFile>> {
  return useMutation<PemFile, ApiError, () => Promise<PemFile>>({
    mutationFn: (readFile) => readFile(),
    onSuccess: ({ fileName, content }) => downloadTextFile(fileName, content, PEM_MIME_TYPE),
  });
}
