import { request } from '../../../api/client';
import type {
  AppIdChanges,
  ClaimMapping,
  CreateIdentityPoolInput,
  GuestAccessInput,
  IdentitiesPage,
  IdentityDetail,
  IdentityPoolDetail,
  IdentityPoolSummary,
  ProviderInput,
  RoleChoice,
  RoleMapping,
  RoleOption,
} from './identity-pool-types';

const POOLS_URL = '/cognito/identity-pools';

function poolUrl(id: string): string {
  return `${POOLS_URL}/${encodeURIComponent(id)}`;
}

function providerUrl(id: string, key: string): string {
  return `${poolUrl(id)}/providers/${encodeURIComponent(key)}`;
}

export const identityPoolsApi = {
  list: async (): Promise<IdentityPoolSummary[]> =>
    (await request<{ identityPools: IdentityPoolSummary[] }>(POOLS_URL)).identityPools,
  get: async (id: string): Promise<IdentityPoolDetail> =>
    (await request<{ identityPool: IdentityPoolDetail }>(poolUrl(id))).identityPool,
  create: async (input: CreateIdentityPoolInput): Promise<IdentityPoolSummary> =>
    (
      await request<{ identityPool: IdentityPoolSummary }>(POOLS_URL, {
        method: 'POST',
        body: input,
      })
    ).identityPool,
  update: (id: string, changes: { name?: string; allowClassicFlow?: boolean }): Promise<void> =>
    request<void>(poolUrl(id), { method: 'PATCH', body: changes }),
  delete: (id: string): Promise<void> => request<void>(poolUrl(id), { method: 'DELETE' }),
  setAuthenticatedRole: (id: string, role: RoleChoice): Promise<void> =>
    request<void>(`${poolUrl(id)}/authenticated-access`, { method: 'PUT', body: { role } }),
  setGuestAccess: (id: string, input: GuestAccessInput): Promise<void> =>
    request<void>(`${poolUrl(id)}/guest-access`, { method: 'PUT', body: input }),
  setTags: (
    id: string,
    tags: Record<string, string>,
    loaded: Record<string, string>,
  ): Promise<void> =>
    request<void>(`${poolUrl(id)}/tags`, { method: 'PUT', body: { tags, loaded } }),

  addProvider: async (id: string, input: ProviderInput): Promise<string> =>
    (
      await request<{ provider: { key: string } }>(`${poolUrl(id)}/providers`, {
        method: 'POST',
        body: input,
      })
    ).provider.key,
  updateAppId: (id: string, key: string, changes: AppIdChanges): Promise<void> =>
    request<void>(providerUrl(id, key), { method: 'PATCH', body: changes }),
  deleteProvider: (id: string, key: string): Promise<void> =>
    request<void>(providerUrl(id, key), { method: 'DELETE' }),
  setRoleMapping: (
    id: string,
    key: string,
    roleMapping: RoleMapping | null,
    loaded: RoleMapping | null,
  ): Promise<void> =>
    request<void>(`${providerUrl(id, key)}/role-mapping`, {
      method: 'PUT',
      body: { roleMapping, loaded },
    }),
  setClaimMapping: (
    id: string,
    key: string,
    claimMapping: ClaimMapping,
    loaded: ClaimMapping,
  ): Promise<void> =>
    request<void>(`${providerUrl(id, key)}/claim-mapping`, {
      method: 'PUT',
      body: { claimMapping, loaded },
    }),

  listIdentities: (id: string, nextToken: string | null): Promise<IdentitiesPage> =>
    request<IdentitiesPage>(
      `${poolUrl(id)}/identities${nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : ''}`,
    ),
  getIdentity: async (id: string, identityId: string): Promise<IdentityDetail> =>
    (
      await request<{ identity: IdentityDetail }>(
        `${poolUrl(id)}/identities/${encodeURIComponent(identityId)}`,
      )
    ).identity,
  deleteIdentities: async (id: string, identityIds: string[]): Promise<string[]> =>
    (
      await request<{ unprocessedIdentityIds: string[] }>(`${poolUrl(id)}/identities/delete`, {
        method: 'POST',
        body: { identityIds },
      })
    ).unprocessedIdentityIds,

  /** The IAM pages' list, which also says whom each role trusts. */
  listRoles: async (): Promise<RoleOption[]> =>
    (await request<{ roles: RoleOption[] }>('/iam/roles')).roles,
};
