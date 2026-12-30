import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { refreshAfterDelete } from '../../../api/remove-queries-once-unused';
import { cloudFrontKeys } from '../cloudfront-queries';
import type {
  Edit,
  KeyGroup,
  KeyGroupDetail,
  KeyGroupSettings,
  NewPublicKey,
  PublicKey,
  PublicKeyDetail,
} from '../cloudfront-types';

/** A key names its groups, so what changes a group changes the keys too. */
export const KEY_CHANGE_KEYS = [cloudFrontKeys.publicKeys, cloudFrontKeys.keyGroups] as const;

const PUBLIC_KEYS = '/cloudfront/public-keys';
const KEY_GROUPS = '/cloudfront/key-groups';

function pathOf(resources: string, id: string): string {
  return `${resources}/${encodeURIComponent(id)}`;
}

export function createPublicKey(key: NewPublicKey): Promise<unknown> {
  return request<unknown>(PUBLIC_KEYS, { method: 'POST', body: key });
}

export function updatePublicKey(
  id: string,
  edit: Edit<Pick<PublicKey, 'description'>>,
): Promise<void> {
  return request<void>(pathOf(PUBLIC_KEYS, id), { method: 'PUT', body: edit });
}

export function createKeyGroup(settings: KeyGroupSettings): Promise<unknown> {
  return request<unknown>(KEY_GROUPS, { method: 'POST', body: settings });
}

export function updateKeyGroup(id: string, edit: Edit<KeyGroupSettings>): Promise<void> {
  return request<void>(pathOf(KEY_GROUPS, id), { method: 'PUT', body: edit });
}

export async function readPublicKey(id: string): Promise<PublicKeyDetail> {
  return (await request<{ publicKey: PublicKeyDetail }>(pathOf(PUBLIC_KEYS, id))).publicKey;
}

export async function readKeyGroup(id: string): Promise<KeyGroupDetail> {
  return (await request<{ keyGroup: KeyGroupDetail }>(pathOf(KEY_GROUPS, id))).keyGroup;
}

export function usePublicKeys(): UseQueryResult<PublicKey[], ApiError> {
  return useQuery<PublicKey[], ApiError>({
    queryKey: cloudFrontKeys.publicKeyList,
    queryFn: async () => (await request<{ publicKeys: PublicKey[] }>(PUBLIC_KEYS)).publicKeys,
  });
}

export function usePublicKey(id: string): UseQueryResult<PublicKeyDetail, ApiError> {
  return useQuery<PublicKeyDetail, ApiError>({
    queryKey: cloudFrontKeys.publicKey(id),
    queryFn: () => readPublicKey(id),
  });
}

export function useKeyGroups(): UseQueryResult<KeyGroup[], ApiError> {
  return useQuery<KeyGroup[], ApiError>({
    queryKey: cloudFrontKeys.keyGroupList,
    queryFn: async () => (await request<{ keyGroups: KeyGroup[] }>(KEY_GROUPS)).keyGroups,
  });
}

export function useKeyGroup(id: string): UseQueryResult<KeyGroupDetail, ApiError> {
  return useQuery<KeyGroupDetail, ApiError>({
    queryKey: cloudFrontKeys.keyGroup(id),
    queryFn: () => readKeyGroup(id),
  });
}

export function useDeletePublicKey(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (id) => request<void>(pathOf(PUBLIC_KEYS, id), { method: 'DELETE' }),
    onSuccess: (_result, id) =>
      refreshAfterDelete(queryClient, cloudFrontKeys.publicKey(id), KEY_CHANGE_KEYS),
  });
}

export function useDeleteKeyGroup(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (id) => request<void>(pathOf(KEY_GROUPS, id), { method: 'DELETE' }),
    onSuccess: (_result, id) =>
      refreshAfterDelete(queryClient, cloudFrontKeys.keyGroup(id), KEY_CHANGE_KEYS),
  });
}
