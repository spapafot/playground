import { request } from '../../../api/client';
import type { SaveTagsInput } from '../apigateway-types';
import type { UsagePlan } from '../usage-plans/usage-plans-types';
import type {
  ApiKey,
  ApiKeyDetail,
  CreateApiKeyInput,
  ImportApiKeysInput,
  ImportApiKeysResult,
  UpdateApiKeyInput,
} from './api-keys-types';

const API_KEYS_PATH = '/apigateway/api-keys';

function apiKeyPath(keyId: string): string {
  return `${API_KEYS_PATH}/${encodeURIComponent(keyId)}`;
}

export const apiKeysApi = {
  list: async (): Promise<ApiKey[]> =>
    (await request<{ apiKeys: ApiKey[] }>(API_KEYS_PATH)).apiKeys,
  get: async (keyId: string): Promise<ApiKeyDetail> =>
    (await request<{ apiKey: ApiKeyDetail }>(apiKeyPath(keyId))).apiKey,
  create: async (input: CreateApiKeyInput): Promise<ApiKeyDetail> =>
    (await request<{ apiKey: ApiKeyDetail }>(API_KEYS_PATH, { method: 'POST', body: input }))
      .apiKey,
  update: async (keyId: string, input: UpdateApiKeyInput): Promise<ApiKeyDetail> =>
    (await request<{ apiKey: ApiKeyDetail }>(apiKeyPath(keyId), { method: 'PUT', body: input }))
      .apiKey,
  remove: (keyId: string): Promise<void> => request<void>(apiKeyPath(keyId), { method: 'DELETE' }),
  importKeys: (input: ImportApiKeysInput): Promise<ImportApiKeysResult> =>
    request<ImportApiKeysResult>(`${API_KEYS_PATH}/import`, { method: 'POST', body: input }),
  setTags: (keyId: string, input: SaveTagsInput): Promise<void> =>
    request<void>(`${apiKeyPath(keyId)}/tags`, { method: 'PUT', body: input }),
  listUsagePlans: async (keyId: string): Promise<UsagePlan[]> =>
    (await request<{ usagePlans: UsagePlan[] }>(`${apiKeyPath(keyId)}/usage-plans`)).usagePlans,
};
