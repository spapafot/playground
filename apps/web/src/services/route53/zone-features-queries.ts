import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { kmsQueryKeys } from '../kms/kms-queries';
import { invalidateZones, route53Keys } from './route53-queries';
import type {
  ChangeBatch,
  Dnssec,
  GuardrailStatuses,
  HostedZoneTier,
  KeySigningKey,
  NewKeySigningKey,
  RecordChange,
  RecordProtection,
} from './route53-types';
import { zoneFeaturesApi } from './zone-features-api';

/** All below the key of the zone, so that a change of the zone reads them again. */
export const zoneFeatureKeys = {
  changeBatches: (zoneId: string) => [...route53Keys.hostedZone(zoneId), 'change-batches'] as const,
  recordChanges: (zoneId: string) => [...route53Keys.hostedZone(zoneId), 'record-changes'] as const,
  dnssec: (zoneId: string) => [...route53Keys.hostedZone(zoneId), 'dnssec'] as const,
  protections: (zoneId: string) => [...route53Keys.hostedZone(zoneId), 'protections'] as const,
};

/** A mutation of one setting of a zone. After a failure too, the page shows what is stored. */
function useZoneMutation<Variables>(
  mutationFn: (variables: Variables) => Promise<void>,
): UseMutationResult<void, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Variables>({
    mutationFn,
    onSettled: () => invalidateZones(queryClient),
  });
}

export function useChangeTier(zoneId: string): UseMutationResult<void, ApiError, HostedZoneTier> {
  return useZoneMutation((tier) => zoneFeaturesApi.changeTier(zoneId, tier));
}

export function useSaveGuardrails(
  zoneId: string,
): UseMutationResult<void, ApiError, GuardrailStatuses> {
  return useZoneMutation((guardrails) => zoneFeaturesApi.saveGuardrails(zoneId, guardrails));
}

export function useSetAcceleratedRecovery(
  zoneId: string,
): UseMutationResult<void, ApiError, boolean> {
  return useZoneMutation((isEnabled) => zoneFeaturesApi.setAcceleratedRecovery(zoneId, isEnabled));
}

export function useChangeBatches(
  zoneId: string,
  isEnabled: boolean,
): UseQueryResult<ChangeBatch[], ApiError> {
  return useQuery<ChangeBatch[], ApiError>({
    queryKey: zoneFeatureKeys.changeBatches(zoneId),
    queryFn: () => zoneFeaturesApi.listChangeBatches(zoneId),
    enabled: isEnabled,
  });
}

export function useRecordChanges(
  zoneId: string,
  isEnabled: boolean,
): UseQueryResult<RecordChange[], ApiError> {
  return useQuery<RecordChange[], ApiError>({
    queryKey: zoneFeatureKeys.recordChanges(zoneId),
    queryFn: () => zoneFeaturesApi.listRecordChanges(zoneId),
    enabled: isEnabled,
  });
}

export function useRecordProtections(zoneId: string): UseQueryResult<RecordProtection[], ApiError> {
  return useQuery<RecordProtection[], ApiError>({
    queryKey: zoneFeatureKeys.protections(zoneId),
    queryFn: () => zoneFeaturesApi.listProtections(zoneId),
  });
}

export function useAddProtections(
  zoneId: string,
): UseMutationResult<void, ApiError, RecordProtection[]> {
  return useZoneMutation((protections) => zoneFeaturesApi.addProtections(zoneId, protections));
}

export function useRemoveProtections(
  zoneId: string,
): UseMutationResult<void, ApiError, Pick<RecordProtection, 'recordName' | 'recordType'>[]> {
  return useZoneMutation((protections) => zoneFeaturesApi.removeProtections(zoneId, protections));
}

export function useDnssec(zoneId: string): UseQueryResult<Dnssec, ApiError> {
  return useQuery<Dnssec, ApiError>({
    queryKey: zoneFeatureKeys.dnssec(zoneId),
    queryFn: () => zoneFeaturesApi.getDnssec(zoneId),
  });
}

/** A change of the keys can make a key in KMS too, so its lists are read again. */
function useKeyMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: () =>
      Promise.all([
        invalidateZones(queryClient),
        queryClient.invalidateQueries({ queryKey: kmsQueryKeys.all }),
      ]),
  });
}

export function useEnableSigning(
  zoneId: string,
): UseMutationResult<void, ApiError, NewKeySigningKey | null> {
  return useKeyMutation((newKey) => zoneFeaturesApi.enableSigning(zoneId, newKey));
}

export function useCreateKeySigningKey(
  zoneId: string,
): UseMutationResult<KeySigningKey, ApiError, NewKeySigningKey & { isActive: boolean }> {
  return useKeyMutation((key) => zoneFeaturesApi.createKeySigningKey(zoneId, key));
}

export function useDisableSigning(zoneId: string): UseMutationResult<void, ApiError, void> {
  return useZoneMutation(() => zoneFeaturesApi.disableSigning(zoneId));
}

export function useChangeKeyStatus(
  zoneId: string,
): UseMutationResult<void, ApiError, { name: string; isActive: boolean }> {
  return useZoneMutation(({ name, isActive }) =>
    zoneFeaturesApi.changeKeySigningKeyStatus(zoneId, name, isActive),
  );
}

export function useDeleteKeySigningKey(zoneId: string): UseMutationResult<void, ApiError, string> {
  return useZoneMutation((name) => zoneFeaturesApi.deleteKeySigningKey(zoneId, name));
}
