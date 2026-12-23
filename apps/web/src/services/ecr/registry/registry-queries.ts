import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { repositoryApiPath } from '../ecr-api';
import { ecrQueryKeys } from '../ecr-queries';
import type { SavePolicyInput } from '../ecr-types';

const POLICY_API_PATH = '/ecr/registry/policy';
const SCANNING_API_PATH = '/ecr/registry/scanning';
const REPLICATION_API_PATH = '/ecr/registry/replication';
const REPLICATION_IN_PROGRESS = 'IN_PROGRESS';
const REPLICATION_POLL_INTERVAL_MS = 2000;

export type ScanType = 'BASIC' | 'ENHANCED';

export interface RegistryScanning {
  scanType: ScanType;
  /** Repositories that are scanned again as new vulnerabilities become known; ENHANCED only. */
  continuousScanFilters: string[];
  scanOnPushFilters: string[];
  /** Filters for scans by hand, which Playground keeps and does not change; BASIC only. */
  manualScanFilters: string[];
}

/** A save says what it was built from: the API refuses it when that is no longer the setting. */
export interface SaveScanningInput extends Omit<RegistryScanning, 'manualScanFilters'> {
  loaded: RegistryScanning;
}

export interface SaveReplicationInput {
  rules: ReplicationRule[];
  loaded: ReplicationRule[];
}

export interface ReplicationDestination {
  region: string;
  registryId: string;
}

export interface ReplicationRule {
  destinations: ReplicationDestination[];
  /** Repository name prefixes; empty for every repository. */
  prefixFilters: string[];
}

export interface Replication {
  /** This registry: the account ID. */
  registryId: string;
  rules: ReplicationRule[];
}

export interface ReplicationStatus extends ReplicationDestination {
  status: string;
  failureCode: string | null;
}

export const registryKeys = {
  policy: [...ecrQueryKeys.registry, 'policy'] as const,
  scanning: [...ecrQueryKeys.registry, 'scanning'] as const,
  replication: [...ecrQueryKeys.registry, 'replication'] as const,
};

export function useRegistryPolicy(): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: registryKeys.policy,
    queryFn: async () => (await request<{ policy: string | null }>(POLICY_API_PATH)).policy,
  });
}

/** Stores the policy text, or deletes the policy for null. */
export function useSaveRegistryPolicy(): UseMutationResult<void, ApiError, SavePolicyInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SavePolicyInput>({
    mutationFn: ({ policy, loaded }) =>
      policy === null
        ? request<void>(POLICY_API_PATH, { method: 'DELETE', body: { loaded } })
        : request<void>(POLICY_API_PATH, { method: 'PUT', body: { policy, loaded } }),
    // Also after a refusal: the page then shows the new policy
    onSettled: () => queryClient.invalidateQueries({ queryKey: registryKeys.policy }),
  });
}

export function useRegistryScanning(): UseQueryResult<RegistryScanning, ApiError> {
  return useQuery<RegistryScanning, ApiError>({
    queryKey: registryKeys.scanning,
    queryFn: async () =>
      (await request<{ scanning: RegistryScanning }>(SCANNING_API_PATH)).scanning,
  });
}

export function useSaveRegistryScanning(): UseMutationResult<void, ApiError, SaveScanningInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveScanningInput>({
    mutationFn: (input) => request<void>(SCANNING_API_PATH, { method: 'PUT', body: input }),
    // Also after a refusal: the form then continues from the new configuration
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: registryKeys.scanning }),
        // The registry's filters decide how each repository is scanned
        queryClient.invalidateQueries({ queryKey: ecrQueryKeys.repositories }),
      ]);
    },
  });
}

export function useReplication(): UseQueryResult<Replication, ApiError> {
  return useQuery<Replication, ApiError>({
    queryKey: registryKeys.replication,
    queryFn: async () =>
      (await request<{ replication: Replication }>(REPLICATION_API_PATH)).replication,
  });
}

/** Replaces every rule: ECR stores them as one configuration. */
export function useSaveReplicationRules(): UseMutationResult<void, ApiError, SaveReplicationInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveReplicationInput>({
    mutationFn: (input) => request<void>(REPLICATION_API_PATH, { method: 'PUT', body: input }),
    // Also after a refusal: the page then shows the new rules
    onSettled: () => queryClient.invalidateQueries({ queryKey: registryKeys.replication }),
  });
}

export function useImageReplication(
  repositoryName: string,
  digest: string,
): UseQueryResult<ReplicationStatus[], ApiError> {
  return useQuery<ReplicationStatus[], ApiError>({
    queryKey: [...ecrQueryKeys.image(repositoryName, digest), 'replication'],
    queryFn: async () =>
      (
        await request<{ replicationStatuses: ReplicationStatus[] }>(
          `${repositoryApiPath(repositoryName)}/images/${encodeURIComponent(digest)}/replication`,
        )
      ).replicationStatuses,
    refetchInterval: (query) =>
      query.state.data?.some(({ status }) => status === REPLICATION_IN_PROGRESS)
        ? REPLICATION_POLL_INTERVAL_MS
        : false,
  });
}
