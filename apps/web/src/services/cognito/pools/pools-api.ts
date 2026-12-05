import { request } from '../../../api/client';
import type { DeletionProtection, UserPoolSummary } from '../cognito-types';
import { userPoolApiPath } from '../cognito-queries';
import type {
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

  deleteUserPool: (poolId: string): Promise<void> =>
    request<void>(userPoolApiPath(poolId), { method: 'DELETE' }),

  renameUserPool: (poolId: string, name: string): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/name`, { method: 'PATCH', body: { name } }),

  setFeaturePlan: (poolId: string, tier: SwitchableTier): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/feature-plan`, { method: 'PUT', body: { tier } }),

  setDeletionProtection: (poolId: string, deletionProtection: DeletionProtection): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/deletion-protection`, {
      method: 'PUT',
      body: { deletionProtection },
    }),

  getTags: async (poolId: string): Promise<Record<string, string>> =>
    (await request<{ tags: Record<string, string> }>(`${userPoolApiPath(poolId)}/tags`)).tags,

  /** Replaces the whole tag set; an empty object removes every tag. */
  setTags: (poolId: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${userPoolApiPath(poolId)}/tags`, { method: 'PUT', body: { tags } }),

  getProvisionedLimit: async (category: ProvisionedLimitCategory): Promise<ProvisionedLimit> =>
    (
      await request<{ limit: ProvisionedLimit }>(
        `/cognito/provisioned-limits/${encodeURIComponent(category)}`,
      )
    ).limit,
};
