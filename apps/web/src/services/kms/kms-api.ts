import { request } from '../../api/client';
import type {
  CreateKeyInput,
  KeyAlias,
  KeyDetail,
  KeyManager,
  KeyPrincipal,
  KeyRotation,
  KeySummary,
  RotationInput,
  ScheduledDeletion,
} from './kms-types';

interface IamPrincipalItem {
  arn: string;
  path: string;
}

export function keyApiPath(keyId: string, suffix = ''): string {
  return `/kms/keys/${encodeURIComponent(keyId)}${suffix}`;
}

/** The IAM users and then the IAM roles, each by name, as the wizard's tables list them. */
async function listPrincipals(): Promise<KeyPrincipal[]> {
  const [users, roles] = await Promise.all([
    request<{ users: (IamPrincipalItem & { userName: string })[] }>('/iam/users'),
    request<{ roles: (IamPrincipalItem & { roleName: string })[] }>('/iam/roles'),
  ]);
  const byName = (left: KeyPrincipal, right: KeyPrincipal) => left.name.localeCompare(right.name);
  return [
    ...users.users
      .map(({ userName, arn, path }): KeyPrincipal => ({ name: userName, arn, path, type: 'User' }))
      .sort(byName),
    ...roles.roles
      .map(({ roleName, arn, path }): KeyPrincipal => ({ name: roleName, arn, path, type: 'Role' }))
      .sort(byName),
  ];
}

export const kmsApi = {
  listKeys: async (manager: KeyManager): Promise<KeySummary[]> => {
    const query = manager === 'AWS' ? 'aws' : 'customer';
    return (await request<{ keys: KeySummary[] }>(`/kms/keys?manager=${query}`)).keys;
  },

  getKey: async (keyId: string): Promise<KeyDetail> =>
    (await request<{ key: KeyDetail }>(keyApiPath(keyId))).key,

  createKey: async (input: CreateKeyInput): Promise<KeySummary> =>
    (await request<{ key: KeySummary }>('/kms/keys', { method: 'POST', body: input })).key,

  getPolicy: async (keyId: string): Promise<string> =>
    (await request<{ policy: string }>(keyApiPath(keyId, '/policy'))).policy,

  putPolicy: (keyId: string, policy: string): Promise<void> =>
    request<void>(keyApiPath(keyId, '/policy'), { method: 'PUT', body: { policy } }),

  getTags: async (keyId: string): Promise<Record<string, string>> =>
    (await request<{ tags: Record<string, string> }>(keyApiPath(keyId, '/tags'))).tags,

  putTags: (keyId: string, tags: Record<string, string>): Promise<void> =>
    request<void>(keyApiPath(keyId, '/tags'), { method: 'PUT', body: { tags } }),

  getRotation: async (keyId: string): Promise<KeyRotation> =>
    (await request<{ rotation: KeyRotation }>(keyApiPath(keyId, '/rotation'))).rotation,

  putRotation: (keyId: string, input: RotationInput): Promise<void> =>
    request<void>(keyApiPath(keyId, '/rotation'), { method: 'PUT', body: input }),

  rotateNow: (keyId: string): Promise<void> =>
    request<void>(keyApiPath(keyId, '/rotations'), { method: 'POST' }),

  enableKey: (keyId: string): Promise<void> =>
    request<void>(keyApiPath(keyId, '/enable'), { method: 'POST' }),

  disableKey: (keyId: string): Promise<void> =>
    request<void>(keyApiPath(keyId, '/disable'), { method: 'POST' }),

  scheduleDeletion: async (
    keyId: string,
    pendingWindowInDays: number,
  ): Promise<ScheduledDeletion> =>
    (
      await request<{ deletion: ScheduledDeletion }>(keyApiPath(keyId, '/deletion'), {
        method: 'POST',
        body: { pendingWindowInDays },
      })
    ).deletion,

  cancelDeletion: (keyId: string): Promise<void> =>
    request<void>(keyApiPath(keyId, '/deletion'), { method: 'DELETE' }),

  listAliases: async (keyId: string): Promise<KeyAlias[]> =>
    (await request<{ aliases: KeyAlias[] }>(keyApiPath(keyId, '/aliases'))).aliases,

  createAlias: async (keyId: string, alias: string): Promise<KeyAlias> =>
    (
      await request<{ alias: KeyAlias }>(keyApiPath(keyId, '/aliases'), {
        method: 'POST',
        body: { alias },
      })
    ).alias,

  deleteAlias: (alias: string): Promise<void> =>
    request<void>(`/kms/aliases/${encodeURIComponent(alias)}`, { method: 'DELETE' }),

  listPrincipals,
};
