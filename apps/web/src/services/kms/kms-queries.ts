import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { kmsApi } from './kms-api';
import type {
  CreateGrantInput,
  CreateKeyInput,
  Grant,
  ImportKeyMaterialInput,
  KeyAlias,
  KeyDetail,
  KeyManager,
  KeyMaterial,
  KeyPolicyInput,
  KeyPrincipal,
  KeyRotation,
  KeySummary,
  KeyTagsInput,
  PublicKey,
  RotationInput,
} from './kms-types';

// An on-demand rotation finishes in about a second in the emulator; poll until it has
const ROTATION_IN_PROGRESS_POLL_MS = 1000;
// 30 days is the console's default waiting period
const DEFAULT_DELETION_WINDOW_DAYS = 30;

export const kmsQueryKeys = {
  all: ['kms'] as const,
  /** Prefix of every key list and key page query. */
  keys: ['kms', 'keys'] as const,
  keyList: (manager: KeyManager) => ['kms', 'keys', 'list', manager] as const,
  key: (keyId: string) => ['kms', 'keys', 'detail', keyId] as const,
  policy: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'policy'] as const,
  tags: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'tags'] as const,
  rotation: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'rotation'] as const,
  aliases: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'aliases'] as const,
  publicKey: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'publicKey'] as const,
  grants: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'grants'] as const,
  keyMaterials: (keyId: string) => ['kms', 'keys', 'detail', keyId, 'keyMaterials'] as const,
  principals: ['kms', 'principals'] as const,
};

export function useKeys(manager: KeyManager): UseQueryResult<KeySummary[], ApiError> {
  return useQuery<KeySummary[], ApiError>({
    queryKey: kmsQueryKeys.keyList(manager),
    queryFn: () => kmsApi.listKeys(manager),
  });
}

export function useKey(keyId: string): UseQueryResult<KeyDetail, ApiError> {
  return useQuery<KeyDetail, ApiError>({
    queryKey: kmsQueryKeys.key(keyId),
    queryFn: () => kmsApi.getKey(keyId),
  });
}

export function useKeyPolicy(keyId: string): UseQueryResult<string, ApiError> {
  return useQuery<string, ApiError>({
    queryKey: kmsQueryKeys.policy(keyId),
    queryFn: () => kmsApi.getPolicy(keyId),
  });
}

export function useKeyTags(keyId: string): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: kmsQueryKeys.tags(keyId),
    queryFn: () => kmsApi.getTags(keyId),
  });
}

export function useKeyRotation(keyId: string): UseQueryResult<KeyRotation, ApiError> {
  return useQuery<KeyRotation, ApiError>({
    queryKey: kmsQueryKeys.rotation(keyId),
    queryFn: () => kmsApi.getRotation(keyId),
    refetchInterval: (query) =>
      query.state.data?.onDemandRotationStartDate ? ROTATION_IN_PROGRESS_POLL_MS : false,
  });
}

export function useKeyAliases(keyId: string): UseQueryResult<KeyAlias[], ApiError> {
  return useQuery<KeyAlias[], ApiError>({
    queryKey: kmsQueryKeys.aliases(keyId),
    queryFn: () => kmsApi.listAliases(keyId),
  });
}

export function usePublicKey(keyId: string, enabled = true): UseQueryResult<PublicKey, ApiError> {
  return useQuery<PublicKey, ApiError>({
    queryKey: kmsQueryKeys.publicKey(keyId),
    queryFn: () => kmsApi.getPublicKey(keyId),
    enabled,
  });
}

export function useGrants(keyId: string): UseQueryResult<Grant[], ApiError> {
  return useQuery<Grant[], ApiError>({
    queryKey: kmsQueryKeys.grants(keyId),
    queryFn: () => kmsApi.listGrants(keyId),
  });
}

/**
 * The key materials of a symmetric key with imported material. While a rotation to new material
 * runs (the emulator finishes it about a second later), it polls like the Key rotation tab.
 */
export function useKeyMaterials(
  keyId: string,
  options: { enabled: boolean; rotating: boolean },
): UseQueryResult<KeyMaterial[], ApiError> {
  return useQuery<KeyMaterial[], ApiError>({
    queryKey: kmsQueryKeys.keyMaterials(keyId),
    queryFn: () => kmsApi.listKeyMaterials(keyId),
    enabled: options.enabled,
    refetchInterval: options.rotating ? ROTATION_IN_PROGRESS_POLL_MS : false,
  });
}

export function useKeyPrincipals(): UseQueryResult<KeyPrincipal[], ApiError> {
  return useQuery<KeyPrincipal[], ApiError>({
    queryKey: kmsQueryKeys.principals,
    queryFn: kmsApi.listPrincipals,
  });
}

async function invalidateKeysAndCounts(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: kmsQueryKeys.keys }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useCreateKey(): UseMutationResult<KeySummary, ApiError, CreateKeyInput> {
  const queryClient = useQueryClient();
  return useMutation<KeySummary, ApiError, CreateKeyInput>({
    mutationFn: kmsApi.createKey,
    onSuccess: () => invalidateKeysAndCounts(queryClient),
  });
}

export type KeyStateAction = 'enable' | 'disable' | 'scheduleDeletion' | 'cancelDeletion';

export interface KeyStateChange {
  action: KeyStateAction;
  keyIds: readonly string[];
  /** Schedule key deletion only; 7-30 days. */
  pendingWindowInDays?: number;
}

export interface KeyStateChangeResult {
  /** The deletion date of the last key scheduled for deletion. */
  deletionDate: string | null;
}

async function changeKeyState(change: KeyStateChange): Promise<KeyStateChangeResult> {
  let deletionDate: string | null = null;
  const changedKeyIds: string[] = [];
  // One key after another: a failure stops the rest, and says which keys were already changed
  for (const keyId of change.keyIds) {
    try {
      if (change.action === 'enable') await kmsApi.enableKey(keyId);
      if (change.action === 'disable') await kmsApi.disableKey(keyId);
      if (change.action === 'cancelDeletion') await kmsApi.cancelDeletion(keyId);
      if (change.action === 'scheduleDeletion') {
        const deletion = await kmsApi.scheduleDeletion(
          keyId,
          change.pendingWindowInDays ?? DEFAULT_DELETION_WINDOW_DAYS,
        );
        deletionDate = deletion.deletionDate;
      }
      changedKeyIds.push(keyId);
    } catch (error) {
      if (!(error instanceof ApiError) || change.keyIds.length === 1) throw error;
      const changedText =
        changedKeyIds.length > 0
          ? `Changed before it: ${changedKeyIds.join(', ')}.`
          : 'No key was changed.';
      throw new ApiError(
        error.status,
        error.code,
        `Stopped at ${keyId}: ${error.message} ${changedText}`,
      );
    }
  }
  return { deletionDate };
}

export function useKeyStateChange(): UseMutationResult<
  KeyStateChangeResult,
  ApiError,
  KeyStateChange
> {
  const queryClient = useQueryClient();
  return useMutation<KeyStateChangeResult, ApiError, KeyStateChange>({
    mutationFn: changeKeyState,
    // Settled, not success: after a failure part way, the keys already changed still refetch
    onSettled: () => invalidateKeysAndCounts(queryClient),
  });
}

export function usePutKeyPolicy(keyId: string): UseMutationResult<void, ApiError, KeyPolicyInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, KeyPolicyInput>({
    mutationFn: (input) => kmsApi.putPolicy(keyId, input),
    // Also after a refusal: the page then shows the policy that is stored now
    onSettled: () => queryClient.invalidateQueries({ queryKey: kmsQueryKeys.policy(keyId) }),
  });
}

export function usePutKeyTags(keyId: string): UseMutationResult<void, ApiError, KeyTagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, KeyTagsInput>({
    mutationFn: (input) => kmsApi.putTags(keyId, input),
    // Also after a failure: some of the tags may have changed before it
    onSettled: () => queryClient.invalidateQueries({ queryKey: kmsQueryKeys.tags(keyId) }),
  });
}

export function usePutKeyRotation(keyId: string): UseMutationResult<void, ApiError, RotationInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, RotationInput>({
    mutationFn: (input) => kmsApi.putRotation(keyId, input),
    // Also after a refusal: the page then shows the rotation as it is now
    onSettled: () => queryClient.invalidateQueries({ queryKey: kmsQueryKeys.rotation(keyId) }),
  });
}

export function useRotateKeyNow(keyId: string): UseMutationResult<void, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => kmsApi.rotateNow(keyId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: kmsQueryKeys.rotation(keyId) }),
        queryClient.invalidateQueries({ queryKey: kmsQueryKeys.keyMaterials(keyId) }),
        queryClient.invalidateQueries({ queryKey: kmsQueryKeys.key(keyId), exact: true }),
      ]),
  });
}

/** The key itself and every tab of it, and the lists that show its state. */
async function invalidateKey(queryClient: QueryClient, keyId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: kmsQueryKeys.key(keyId) }),
    queryClient.invalidateQueries({ queryKey: kmsQueryKeys.keyList('CUSTOMER') }),
  ]);
}

export function useUpdateKeyDescription(keyId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (description) => kmsApi.updateDescription(keyId, description),
    onSuccess: () => invalidateKey(queryClient, keyId),
  });
}

export function useCreateGrant(
  keyId: string,
): UseMutationResult<{ grantId: string }, ApiError, CreateGrantInput> {
  const queryClient = useQueryClient();
  return useMutation<{ grantId: string }, ApiError, CreateGrantInput>({
    mutationFn: (input) => kmsApi.createGrant(keyId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kmsQueryKeys.grants(keyId) }),
  });
}

export type GrantRemoval = 'retire' | 'revoke';

export function useRemoveGrant(
  keyId: string,
): UseMutationResult<void, ApiError, { grantId: string; removal: GrantRemoval }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { grantId: string; removal: GrantRemoval }>({
    mutationFn: ({ grantId, removal }) =>
      removal === 'retire'
        ? kmsApi.retireGrant(keyId, grantId)
        : kmsApi.revokeGrant(keyId, grantId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kmsQueryKeys.grants(keyId) }),
  });
}

export function useImportKeyMaterial(
  keyId: string,
): UseMutationResult<{ keyMaterialId: string | null }, ApiError, ImportKeyMaterialInput> {
  const queryClient = useQueryClient();
  return useMutation<{ keyMaterialId: string | null }, ApiError, ImportKeyMaterialInput>({
    mutationFn: (input) => kmsApi.importKeyMaterial(keyId, input),
    // The key's state and current key material change with an import
    onSuccess: () => invalidateKey(queryClient, keyId),
  });
}

export function useDeleteKeyMaterial(
  keyId: string,
): UseMutationResult<void, ApiError, string | undefined> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string | undefined>({
    mutationFn: (keyMaterialId) => kmsApi.deleteKeyMaterial(keyId, keyMaterialId),
    onSuccess: () => invalidateKey(queryClient, keyId),
  });
}

async function invalidateAliases(queryClient: QueryClient, keyId: string): Promise<void> {
  // The lists and General configuration show the aliases too
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: kmsQueryKeys.aliases(keyId) }),
    queryClient.invalidateQueries({ queryKey: kmsQueryKeys.key(keyId), exact: true }),
    queryClient.invalidateQueries({ queryKey: kmsQueryKeys.keyList('CUSTOMER') }),
  ]);
}

export function useCreateKeyAlias(keyId: string): UseMutationResult<KeyAlias, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<KeyAlias, ApiError, string>({
    mutationFn: (alias) => kmsApi.createAlias(keyId, alias),
    onSuccess: () => invalidateAliases(queryClient, keyId),
  });
}

export function useDeleteKeyAlias(keyId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: kmsApi.deleteAlias,
    onSuccess: () => invalidateAliases(queryClient, keyId),
  });
}
