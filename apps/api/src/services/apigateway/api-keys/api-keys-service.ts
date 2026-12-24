import {
  type ApiKey as ApiKeyShape,
  CreateApiKeyCommand,
  DeleteApiKeyCommand,
  GetApiKeyCommand,
  ImportApiKeysCommand,
  paginateGetApiKeys,
  type PatchOperation,
  UpdateApiKeyCommand,
} from '@aws-sdk/client-api-gateway';
import type { ApigatewayContext } from '../apigateway-context.js';
import { restResourceArn, setRestResourceTags } from '../rest-resource-tags.js';

export interface ApiKey {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  createdDate: string | null;
  lastUpdatedDate: string | null;
  tags: Record<string, string>;
}

/** One key with its value, which only the details page shows. */
export interface ApiKeyDetail extends ApiKey {
  value: string | null;
}

export interface CreateApiKeyInput {
  name: string;
  description: string;
  enabled: boolean;
  /** Left out to let API Gateway generate the value. */
  value?: string;
  tags: Record<string, string>;
}

export interface UpdateApiKeyInput {
  name: string;
  description: string;
  enabled: boolean;
}

export interface ImportApiKeysResult {
  ids: string[];
  warnings: string[];
}

export function toApiKey(key: ApiKeyShape): ApiKey {
  return {
    id: key.id ?? '',
    name: key.name ?? '',
    description: key.description || null,
    enabled: key.enabled ?? false,
    createdDate: key.createdDate?.toISOString() ?? null,
    lastUpdatedDate: key.lastUpdatedDate?.toISOString() ?? null,
    tags: key.tags ?? {},
  };
}

function toApiKeyDetail(key: ApiKeyShape): ApiKeyDetail {
  return { ...toApiKey(key), value: key.value ?? null };
}

export function apiKeyArn(region: string, keyId: string): string {
  return restResourceArn(region, `/apikeys/${keyId}`);
}

/** Only the fields that changed, so a save without changes sends nothing. */
export function apiKeyPatches(current: ApiKey, input: UpdateApiKeyInput): PatchOperation[] {
  const patches: PatchOperation[] = [];
  if (input.name !== current.name) {
    patches.push({ op: 'replace', path: '/name', value: input.name });
  }
  if (input.description !== (current.description ?? '')) {
    patches.push({ op: 'replace', path: '/description', value: input.description });
  }
  if (input.enabled !== current.enabled) {
    patches.push({ op: 'replace', path: '/enabled', value: String(input.enabled) });
  }
  return patches;
}

export function createApiKeysService(context: ApigatewayContext) {
  async function listApiKeys(): Promise<ApiKey[]> {
    const keys: ApiKey[] = [];
    for await (const page of paginateGetApiKeys({ client: context.rest() }, {})) {
      keys.push(...(page.items ?? []).map(toApiKey));
    }
    return keys.sort((left, right) => left.name.localeCompare(right.name));
  }

  async function getApiKey(keyId: string): Promise<ApiKeyDetail> {
    const key = await context
      .rest()
      .send(new GetApiKeyCommand({ apiKey: keyId, includeValue: true }));
    return toApiKeyDetail(key);
  }

  async function createApiKey(input: CreateApiKeyInput): Promise<ApiKeyDetail> {
    const created = await context.rest().send(
      new CreateApiKeyCommand({
        name: input.name,
        description: input.description || undefined,
        enabled: input.enabled,
        value: input.value,
        tags: Object.keys(input.tags).length > 0 ? input.tags : undefined,
      }),
    );
    return toApiKeyDetail(created);
  }

  async function updateApiKey(keyId: string, input: UpdateApiKeyInput): Promise<ApiKeyDetail> {
    const patchOperations = apiKeyPatches(await getApiKey(keyId), input);
    if (patchOperations.length > 0) {
      await context.rest().send(new UpdateApiKeyCommand({ apiKey: keyId, patchOperations }));
    }
    return getApiKey(keyId);
  }

  async function deleteApiKey(keyId: string): Promise<void> {
    await context.rest().send(new DeleteApiKeyCommand({ apiKey: keyId }));
  }

  /** Imports keys from the console's CSV format (name, key, description, enabled ...). */
  async function importApiKeys(csv: string, failOnWarnings: boolean): Promise<ImportApiKeysResult> {
    const result = await context.rest().send(
      new ImportApiKeysCommand({
        body: new TextEncoder().encode(csv),
        format: 'csv',
        failOnWarnings,
      }),
    );
    return { ids: result.ids ?? [], warnings: result.warnings ?? [] };
  }

  async function setApiKeyTags(
    keyId: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    await setRestResourceTags(context.rest(), apiKeyArn(context.region, keyId), tags, loaded);
  }

  return {
    listApiKeys,
    getApiKey,
    createApiKey,
    updateApiKey,
    deleteApiKey,
    importApiKeys,
    setApiKeyTags,
  };
}

export type ApiKeysService = ReturnType<typeof createApiKeysService>;
