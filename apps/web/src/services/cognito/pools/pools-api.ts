import { request } from '../../../api/client';
import type { DeletionProtection, UserPoolSummary } from '../cognito-types';
import { userPoolApiPath } from '../cognito-queries';
import type {
  EncryptionKeyInput,
  ProvisionedLimit,
  ProvisionedLimitCategory,
  SetUpApplicationInput,
  SetUpApplicationResult,
  SwitchableTier,
} from './pools-types';

const USER_POOLS_API_PATH = '/cognito/user-pools';

export const poolsApi = {
  listUserPools: async (): Promise<UserPoolSummary[]> =>
    (await request<{ userPools: UserPoolSummary[] }>(USER_POOLS_API_PATH)).userPools,

  setUpApplication: (input: SetUpApplicationInput): Promise<SetUpApplicationResult> =>
    request<SetUpApplicationResult>(`${USER_POOLS_API_PATH}/setup`, {
      method: 'POST',
      body: input,
    }),

  /** `domains` are the ones that the user agreed to delete with the pool. */
  deleteUserPool: (poolId: string, domains: readonly string[]): Promise<void> => {
    const query = new URLSearchParams(domains.map((domain) => ['domain', domain]));
    const path = userPoolApiPath(poolId);
    return request<void>(domains.length > 0 ? `${path}?${query.toString()}` : path, {
      method: 'DELETE',
    });
  },

  renameUserPool: (poolId: string, name: string): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/name`, { method: 'PATCH', body: { name } }),

  setFeaturePlan: (poolId: string, tier: SwitchableTier): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/feature-plan`, { method: 'PUT', body: { tier } }),

  setDeletionProtection: (poolId: string, deletionProtection: DeletionProtection): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/deletion-protection`, {
      method: 'PUT',
      body: { deletionProtection },
    }),

  /** The key policy must let Cognito use a customer managed key. */
  setEncryptionKey: (poolId: string, key: EncryptionKeyInput): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/encryption`, { method: 'PUT', body: key }),

  getTags: async (poolId: string): Promise<Record<string, string>> =>
    (await request<{ tags: Record<string, string> }>(`${userPoolApiPath(poolId)}/tags`)).tags,

  /** `loaded` are the tags that the form was opened with; what was added since then stays. */
  setTags: (
    poolId: string,
    tags: Record<string, string>,
    loaded: Record<string, string>,
  ): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/tags`, { method: 'PUT', body: { tags, loaded } }),

  getProvisionedLimit: async (category: ProvisionedLimitCategory): Promise<ProvisionedLimit> =>
    (
      await request<{ limit: ProvisionedLimit }>(
        `/cognito/provisioned-limits/${encodeURIComponent(category)}`,
      )
    ).limit,
};
