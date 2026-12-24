import { request } from '../../../api/client';
import type { SaveTagsInput } from '../apigateway-types';
import type {
  ApiStageInput,
  CreateUsagePlanInput,
  UsagePlan,
  UsagePlanKey,
  UsagePlanSettings,
} from './usage-plans-types';

const USAGE_PLANS_PATH = '/apigateway/usage-plans';

function usagePlanPath(usagePlanId: string): string {
  return `${USAGE_PLANS_PATH}/${encodeURIComponent(usagePlanId)}`;
}

export const usagePlansApi = {
  list: async (): Promise<UsagePlan[]> =>
    (await request<{ usagePlans: UsagePlan[] }>(USAGE_PLANS_PATH)).usagePlans,
  get: async (usagePlanId: string): Promise<UsagePlan> =>
    (await request<{ usagePlan: UsagePlan }>(usagePlanPath(usagePlanId))).usagePlan,
  create: async (input: CreateUsagePlanInput): Promise<UsagePlan> =>
    (await request<{ usagePlan: UsagePlan }>(USAGE_PLANS_PATH, { method: 'POST', body: input }))
      .usagePlan,
  update: async (usagePlanId: string, input: UsagePlanSettings): Promise<UsagePlan> =>
    (
      await request<{ usagePlan: UsagePlan }>(usagePlanPath(usagePlanId), {
        method: 'PUT',
        body: input,
      })
    ).usagePlan,
  remove: (usagePlanId: string): Promise<void> =>
    request<void>(usagePlanPath(usagePlanId), { method: 'DELETE' }),
  addApiStage: async (usagePlanId: string, apiStage: ApiStageInput): Promise<UsagePlan> =>
    (
      await request<{ usagePlan: UsagePlan }>(`${usagePlanPath(usagePlanId)}/api-stages`, {
        method: 'POST',
        body: apiStage,
      })
    ).usagePlan,
  removeApiStage: async (usagePlanId: string, apiStage: ApiStageInput): Promise<UsagePlan> => {
    const query = new URLSearchParams({ apiId: apiStage.apiId, stage: apiStage.stage });
    const path = `${usagePlanPath(usagePlanId)}/api-stages?${query.toString()}`;
    return (await request<{ usagePlan: UsagePlan }>(path, { method: 'DELETE' })).usagePlan;
  },
  listKeys: async (usagePlanId: string): Promise<UsagePlanKey[]> =>
    (await request<{ keys: UsagePlanKey[] }>(`${usagePlanPath(usagePlanId)}/keys`)).keys,
  addKey: (usagePlanId: string, keyId: string): Promise<void> =>
    request<void>(`${usagePlanPath(usagePlanId)}/keys`, { method: 'POST', body: { keyId } }),
  removeKey: (usagePlanId: string, keyId: string): Promise<void> =>
    request<void>(`${usagePlanPath(usagePlanId)}/keys/${encodeURIComponent(keyId)}`, {
      method: 'DELETE',
    }),
  setTags: (usagePlanId: string, input: SaveTagsInput): Promise<void> =>
    request<void>(`${usagePlanPath(usagePlanId)}/tags`, { method: 'PUT', body: input }),
};
