import {
  APIGatewayClient,
  CreateApiKeyCommand,
  GetApiKeyCommand,
  GetApiKeysCommand,
  GetTagsCommand,
  ImportApiKeysCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateApiKeyCommand,
} from '@aws-sdk/client-api-gateway';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { apiKeyPatches, createApiKeysService, toApiKey } from './api-keys-service.js';
import { createApiKeyRoutes } from './routes.js';

const restMock = mockClient(APIGatewayClient);
const service = createApiKeysService(createTestApigatewayContext());
const routes = new Hono().route('/api-keys', createApiKeyRoutes(service));
const KEY = {
  id: 'k1',
  name: 'mobile',
  description: 'Mobile app',
  enabled: true,
  value: 'abcdefghijklmnopqrstuvwxyz',
  createdDate: new Date('2026-12-19T08:00:00Z'),
  tags: { team: 'web' },
};

function post(path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => restMock.reset());

describe('API keys service', () => {
  it('should list keys by name without their values', async () => {
    // Arrange
    restMock.on(GetApiKeysCommand).resolves({ items: [KEY, { ...KEY, id: 'k0', name: 'admin' }] });

    // Act
    const keys = await service.listApiKeys();

    // Assert
    expect(keys.map((key) => key.name)).toEqual(['admin', 'mobile']);
    expect(keys[1]).not.toHaveProperty('value');
  });

  it('should read one key with its value', async () => {
    // Arrange
    restMock.on(GetApiKeyCommand).resolves(KEY);

    // Act
    const key = await service.getApiKey('k1');

    // Assert
    expect(key.value).toBe(KEY.value);
    expect(restMock.commandCalls(GetApiKeyCommand)[0]?.args[0].input).toEqual({
      apiKey: 'k1',
      includeValue: true,
    });
  });

  it('should not enable a key again when only the name changes', () => {
    // Act
    const patches = apiKeyPatches(toApiKey({ ...KEY, enabled: false }), { name: 'phone' });

    // Assert
    expect(patches).toEqual([{ op: 'replace', path: '/name', value: 'phone' }]);
  });

  it('should patch only the fields that changed', () => {
    // Arrange
    const current = toApiKey(KEY);

    // Act
    const patches = apiKeyPatches(current, { name: 'mobile', description: '', enabled: false });

    // Assert
    expect(patches).toEqual([
      { op: 'replace', path: '/description', value: '' },
      { op: 'replace', path: '/enabled', value: 'false' },
    ]);
  });

  it('should skip the update when nothing changed', async () => {
    // Arrange
    restMock.on(GetApiKeyCommand).resolves(KEY);

    // Act
    await service.updateApiKey('k1', { name: 'mobile', description: 'Mobile app', enabled: true });

    // Assert
    expect(restMock.commandCalls(UpdateApiKeyCommand)).toHaveLength(0);
  });

  it('should replace the tags of a key by its ARN', async () => {
    // Arrange
    restMock.on(GetTagsCommand).resolves({ tags: { team: 'web', old: 'x' } });
    restMock.on(UntagResourceCommand).resolves({});
    restMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setApiKeyTags('k1', { team: 'mobile' });

    // Assert
    expect(restMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: 'arn:aws:apigateway:us-east-1::/apikeys/k1',
      tagKeys: ['old'],
    });
    expect(restMock.commandCalls(TagResourceCommand)[0]?.args[0].input.tags).toEqual({
      team: 'mobile',
    });
  });
});

describe('API key routes', () => {
  it('should create a key with a custom value and leave an empty description out', async () => {
    // Arrange
    restMock.on(CreateApiKeyCommand).resolves(KEY);

    // Act
    const response = await post('/api-keys', {
      name: 'mobile',
      description: '',
      enabled: true,
      value: KEY.value,
      tags: {},
    });

    // Assert
    expect(response.status).toBe(201);
    expect(restMock.commandCalls(CreateApiKeyCommand)[0]?.args[0].input).toEqual({
      name: 'mobile',
      description: undefined,
      enabled: true,
      value: KEY.value,
      tags: undefined,
    });
  });

  it('should refuse a key value shorter than 20 characters', async () => {
    // Act
    const response = await post('/api-keys', {
      name: 'mobile',
      description: '',
      enabled: true,
      value: 'short',
      tags: {},
    });

    // Assert
    expect(response.status).toBe(400);
    expect(restMock.commandCalls(CreateApiKeyCommand)).toHaveLength(0);
  });

  it('should import keys from CSV', async () => {
    // Arrange
    restMock.on(ImportApiKeysCommand).resolves({ ids: ['k9'], warnings: [] });
    const csv = 'name,key,enabled\npartner,abcdefghijklmnopqrstuvwxyz,true\n';

    // Act
    const response = await post('/api-keys/import', { csv, failOnWarnings: true });

    // Assert
    expect(await response.json()).toEqual({ ids: ['k9'], warnings: [] });
    const input = restMock.commandCalls(ImportApiKeysCommand)[0]?.args[0].input;
    expect(input?.format).toBe('csv');
    expect(input?.failOnWarnings).toBe(true);
    expect(new TextDecoder().decode(input?.body as Uint8Array)).toBe(csv.trim());
  });
});
