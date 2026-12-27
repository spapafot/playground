import {
  CreateApiKeyCredentialProviderCommand,
  UpdateWorkloadIdentityCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { liveControlClient, sendLive } from '../agentcore-live-helpers.js';
import type { ApiKeyDto, StoredKeyDto } from './api-keys-service.js';

const API_KEYS = '/api-key-credential-providers';
const IDENTITIES = '/workload-identities';

/** Where a page finds the key, which it sends back with a save. */
function storedKey(body: unknown): StoredKeyDto & { secretArn: string } {
  const { credentialProvider } = body as { credentialProvider: ApiKeyDto };
  const { secretArn, secretJsonKey, secretVersionId } = credentialProvider;
  expect(secretVersionId).toEqual(expect.any(String));
  return { secretArn: secretArn ?? '', secretJsonKey, secretVersionId };
}

async function secretValue(arn: string): Promise<string> {
  const path = `/api/secretsmanager/secrets/${encodeURIComponent(arn)}/value`;
  return (await liveApp().request(path)).text();
}

describeLive('API keys', () => {
  it('should add a key, refuse a save from an old page, and replace the key', async () => {
    // Arrange
    const name = uniqueName('lc-ac-key');
    const path = `${API_KEYS}/${name}`;
    const created = await sendLive(API_KEYS, 'POST', { name, apiKey: 'first-key' });
    try {
      expect(created.status).toBe(201);
      const loaded = storedKey(created.body);
      const { body } = await sendLive(API_KEYS);
      expect(body).toMatchObject({
        credentialProviders: expect.arrayContaining([expect.objectContaining({ name })]),
      });

      // Act
      const replaced = await sendLive(path, 'PUT', { apiKey: 'second-key', loaded });
      const outdated = await sendLive(path, 'PUT', { apiKey: 'third-key', loaded });

      // Assert
      expect(replaced.status).toBe(200);
      expect(outdated.status).toBe(409);
      const { secretArn } = storedKey(replaced.body);
      expect(await secretValue(secretArn)).toContain('second-key');

      // Act: the page asks again with what is stored now
      const again = await sendLive(path, 'PUT', {
        apiKey: 'third-key',
        loaded: storedKey((await sendLive(path)).body),
      });

      // Assert
      expect(again.status, JSON.stringify(again.body)).toBe(200);
      expect(await secretValue(secretArn)).toContain('third-key');
    } finally {
      expect((await sendLive(path, 'DELETE')).status).toBe(204);
    }
    expect((await sendLive(path)).status).toBe(404);
  });

  it('should move a key from a secret of the user to one of AgentCore', async () => {
    // Arrange
    const name = uniqueName('lc-ac-key');
    const secret = await liveApp().request('/api/secretsmanager/secrets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, secretString: '{"key":"outside"}' }),
    });
    expect(secret.status).toBe(201);
    try {
      await liveControlClient().send(
        new CreateApiKeyCredentialProviderCommand({
          name,
          apiKeySecretSource: 'EXTERNAL',
          apiKeySecretConfig: { secretId: name, jsonKey: 'key' },
        }),
      );
      const { body: before } = await sendLive(`${API_KEYS}/${name}`);

      // Act
      const { body: after } = await sendLive(`${API_KEYS}/${name}`, 'PUT', { apiKey: 'inside' });

      // Assert
      const source = { secretSource: 'EXTERNAL', secretJsonKey: 'key' };
      expect(before).toMatchObject({ credentialProvider: source });
      expect(after).toMatchObject({
        credentialProvider: { secretSource: 'MANAGED', secretJsonKey: null },
      });
    } finally {
      await sendLive(`${API_KEYS}/${name}`, 'DELETE');
      await liveApp().request(`/api/secretsmanager/secrets/${name}?force=true`, {
        method: 'DELETE',
      });
    }
  });
});

describeLive('workload identities', () => {
  it('should keep a return URL that was added elsewhere', async () => {
    // Arrange
    const name = uniqueName('lc-ac-identity');
    const path = `${IDENTITIES}/${name}`;
    const loaded = ['https://a.example.com/callback'];
    const created = await sendLive(IDENTITIES, 'POST', {
      name,
      allowedReturnUrls: loaded,
      tags: { team: 'agents' },
    });
    try {
      expect(created.status).toBe(201);
      const elsewhere = [...loaded, 'http://localhost:3000/callback'];
      await liveControlClient().send(
        new UpdateWorkloadIdentityCommand({ name, allowedResourceOauth2ReturnUrls: elsewhere }),
      );

      // Act
      const { body } = await sendLive(path, 'PATCH', {
        allowedReturnUrls: ['https://b.example.com/callback'],
        loaded,
      });

      // Assert
      expect(body).toMatchObject({
        workloadIdentity: {
          allowedReturnUrls: ['http://localhost:3000/callback', 'https://b.example.com/callback'],
        },
      });
    } finally {
      expect((await sendLive(path, 'DELETE')).status).toBe(204);
    }
    expect((await sendLive(path)).status).toBe(404);
  });
});
