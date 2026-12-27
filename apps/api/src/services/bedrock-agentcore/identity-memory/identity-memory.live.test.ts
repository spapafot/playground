import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { BatchEvaluationDto } from './batch-evaluations-service.js';
import type { MemoryDto } from './memories-service.js';
import type {
  OAuthClientDto,
  OAuthClientSummaryDto,
  TokenVaultDto,
} from './outbound-auth-service.js';

const BASE = '/api/bedrock-agentcore';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 500;
const WAIT_TIMEOUT_MS = 30_000;
const TEST_TIMEOUT_MS = 60_000;
const FINISHED_EVALUATION_STATUSES = new Set([
  'COMPLETED',
  'COMPLETED_WITH_ERRORS',
  'FAILED',
  'STOPPED',
]);
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';
const SEMANTIC_NAMESPACE = '/strategies/{memoryStrategyId}/actors/{actorId}';

const RANDOM_SUFFIX_LENGTH = 4;

/**
 * Memory and batch evaluation names allow letters, digits and underscores, at most 48: uniqueName
 * joins with "-" and is too long here.
 */
function underscoreName(tag: string): string {
  const random = Math.random()
    .toString(36)
    .slice(2, 2 + RANDOM_SUFFIX_LENGTH);
  return `lc_agentcore_identity_memory_${tag}_${Date.now().toString(36)}${random}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describeLive('AgentCore identity and memory (live)', () => {
  const app = liveApp();
  const oauthNames: string[] = [];
  const memoryIds: string[] = [];
  const evaluationIds: string[] = [];

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`${BASE}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
    };
  }

  async function waitFor<Resource>(
    path: string,
    key: string,
    done: (resource: Resource | null, status: number) => boolean,
  ): Promise<Resource | null> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    for (;;) {
      const response = await send(path);
      const resource = (response.body?.[key] as Resource | undefined) ?? null;
      if (done(resource, response.status) || Date.now() > deadline) return resource;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  function waitForMemory(id: string, status: string) {
    return waitFor<MemoryDto>(`/memories/${id}`, 'memory', (memory) => memory?.status === status);
  }

  function waitForEvaluation(id: string) {
    return waitFor<BatchEvaluationDto>(
      `/batch-evaluations/${id}`,
      'batchEvaluation',
      (evaluation, status) =>
        status === HTTP_NOT_FOUND || FINISHED_EVALUATION_STATUSES.has(evaluation?.status ?? ''),
    );
  }

  afterAll(async () => {
    for (const name of oauthNames) await send(`/oauth2-credential-providers/${name}`, 'DELETE');
    for (const id of memoryIds) await send(`/memories/${id}`, 'DELETE');
    for (const id of evaluationIds) {
      await send(`/batch-evaluations/${id}/stop`, 'POST');
      await waitForEvaluation(id);
      await send(`/batch-evaluations/${id}`, 'DELETE');
    }
    await send('/token-vault', 'PUT', { keyType: 'ServiceManagedKey' });
  }, TEST_TIMEOUT_MS);

  it('should add, read, edit and delete an OAuth client without returning its secret', async () => {
    // Arrange
    const name = uniqueName('lc-agentcore-identity-memory-oauth');
    oauthNames.push(name);

    // Act
    const created = await send('/oauth2-credential-providers', 'POST', {
      name,
      vendor: 'GoogleOauth2',
      clientId: 'lc-client',
      clientSecret: 'lc-live-secret',
    });
    const listed = await send('/oauth2-credential-providers');
    const updated = await send(`/oauth2-credential-providers/${name}`, 'PUT', {
      vendor: 'CustomOauth2',
      clientId: 'lc-client-2',
      clientSecret: 'lc-live-secret-2',
      discoveryUrl: 'https://idp.example.com/.well-known/openid-configuration',
    });
    const deleted = await send(`/oauth2-credential-providers/${name}`, 'DELETE');
    const afterDelete = await send(`/oauth2-credential-providers/${name}`);

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
    const client = created.body?.credentialProvider as OAuthClientDto;
    expect(client).toMatchObject({
      name,
      vendor: 'GoogleOauth2',
      status: 'READY',
      clientId: 'lc-client',
    });
    expect(client.discoveryUrl).toContain('accounts.google.com');
    expect(client.clientSecretArn).toContain(':secretsmanager:');
    expect(JSON.stringify(created.body)).not.toContain('lc-live-secret');
    const names = (listed.body?.credentialProviders as OAuthClientSummaryDto[]).map(
      (item) => item.name,
    );
    expect(names).toContain(name);
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body?.credentialProvider).toMatchObject({
      vendor: 'CustomOauth2',
      clientId: 'lc-client-2',
      discoveryUrl: 'https://idp.example.com/.well-known/openid-configuration',
    });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(afterDelete.status).toBe(HTTP_NOT_FOUND);
  });

  it('should switch the token vault to a customer managed key and back', async () => {
    // Act
    const customer = await send('/token-vault', 'PUT', {
      keyType: 'CustomerManagedKey',
      kmsKeyArn: KMS_KEY_ARN,
    });
    const read = await send('/token-vault');
    const restored = await send('/token-vault', 'PUT', { keyType: 'ServiceManagedKey' });

    // Assert
    expect(customer.status, JSON.stringify(customer.body)).toBe(200);
    expect(read.body?.tokenVault).toMatchObject({
      id: 'default',
      keyType: 'CustomerManagedKey',
      kmsKeyArn: KMS_KEY_ARN,
    });
    expect((restored.body?.tokenVault as TokenVaultDto).keyType).toBe('ServiceManagedKey');
    expect((restored.body?.tokenVault as TokenVaultDto).kmsKeyArn).toBeNull();
  });

  it(
    'should create a memory with strategies, change them in one update and delete it',
    async () => {
      // Arrange
      const name = underscoreName('m');

      // Act
      const created = await send('/memories', 'POST', {
        name,
        description: 'Playground live test',
        eventExpiryDays: 30,
        strategies: [
          { type: 'SEMANTIC', name: 'Semantic', namespaces: [SEMANTIC_NAMESPACE] },
          { type: 'USER_PREFERENCE', name: 'Preferences' },
        ],
      });
      const id = (created.body?.memory as MemoryDto | undefined)?.id ?? '';
      if (id) memoryIds.push(id);
      const active = await waitForMemory(id, 'ACTIVE');
      const [semantic, preferences] = active?.strategies ?? [];
      const updated = await send(`/memories/${id}`, 'PATCH', {
        description: 'Changed',
        eventExpiryDays: 60,
        addStrategies: [{ type: 'SUMMARIZATION', name: 'Summary' }],
        modifyStrategies: [
          { id: semantic?.id, description: 'Facts', namespaces: ['/facts/{actorId}'] },
        ],
        deleteStrategyIds: [preferences?.id],
      });
      const afterUpdate = await waitFor<MemoryDto>(
        `/memories/${id}`,
        'memory',
        (memory) => memory?.status === 'ACTIVE' && memory.strategies.length === 2,
      );
      const listed = await send('/memories');
      const deleted = await send(`/memories/${id}`, 'DELETE');
      const gone = await waitFor<MemoryDto>(
        `/memories/${id}`,
        'memory',
        (_memory, status) => status === HTTP_NOT_FOUND,
      );

      // Assert
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      expect(created.body?.memory).toMatchObject({ name, status: 'CREATING', eventExpiryDays: 30 });
      expect(active?.strategies.map((strategy) => strategy.type)).toEqual([
        'SEMANTIC',
        'USER_PREFERENCE',
      ]);
      expect(preferences?.namespaces.length).toBeGreaterThan(0);
      expect(updated.status, JSON.stringify(updated.body)).toBe(200);
      expect(afterUpdate).toMatchObject({ description: 'Changed', eventExpiryDays: 60 });
      expect(afterUpdate?.strategies.map((strategy) => strategy.type).sort()).toEqual([
        'SEMANTIC',
        'SUMMARIZATION',
      ]);
      expect(
        afterUpdate?.strategies.find((strategy) => strategy.type === 'SEMANTIC'),
      ).toMatchObject({
        description: 'Facts',
        namespaces: ['/facts/{actorId}'],
      });
      expect((listed.body?.memories as MemoryDto[]).find((memory) => memory.id === id)?.name).toBe(
        name,
      );
      expect(deleted.status).toBe(HTTP_NO_CONTENT);
      expect(gone).toBeNull();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should run a batch evaluation to completion and refuse to delete one that still runs',
    async () => {
      // Arrange
      const name = underscoreName('e');
      const body = {
        name,
        description: 'Playground live test',
        evaluatorIds: ['Builtin.Helpfulness', 'Builtin.Correctness'],
        serviceNames: ['lc_agent.DEFAULT'],
        logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
        sessionIds: ['session-1'],
      };

      // Act
      const started = await send('/batch-evaluations', 'POST', body);
      const id = (started.body?.batchEvaluation as BatchEvaluationDto | undefined)?.id ?? '';
      if (id) evaluationIds.push(id);
      const deleteWhileRunning = await send(`/batch-evaluations/${id}`, 'DELETE');
      const finished = await waitForEvaluation(id);
      const listed = await send('/batch-evaluations');
      const deleted = await send(`/batch-evaluations/${id}`, 'DELETE');

      // Assert
      expect(started.status, JSON.stringify(started.body)).toBe(HTTP_CREATED);
      expect(started.body?.batchEvaluation).toMatchObject({
        name,
        status: 'PENDING',
        evaluatorIds: ['Builtin.Helpfulness', 'Builtin.Correctness'],
        dataSource: {
          serviceNames: ['lc_agent.DEFAULT'],
          logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
          logGroupNamePrefixes: [],
          sessionIds: ['session-1'],
        },
      });
      expect(deleteWhileRunning.status).toBe(HTTP_CONFLICT);
      expect(finished?.status).toBe('COMPLETED');
      const ids = (listed.body?.batchEvaluations as BatchEvaluationDto[]).map((item) => item.id);
      expect(ids).toContain(id);
      expect(deleted.status).toBe(HTTP_NO_CONTENT);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should stop a running batch evaluation',
    async () => {
      // Arrange
      const name = underscoreName('s');
      const started = await send('/batch-evaluations', 'POST', {
        name,
        serviceNames: ['svc'],
        logGroupNamePrefixes: ['/aws/'],
      });
      const id = (started.body?.batchEvaluation as BatchEvaluationDto | undefined)?.id ?? '';
      if (id) evaluationIds.push(id);

      // Act
      const stopped = await send(`/batch-evaluations/${id}/stop`, 'POST');
      const finished = await waitForEvaluation(id);
      const stopAgain = await send(`/batch-evaluations/${id}/stop`, 'POST');

      // Assert
      expect(started.status, JSON.stringify(started.body)).toBe(HTTP_CREATED);
      expect(stopped.status).toBe(HTTP_NO_CONTENT);
      expect(finished?.status).toBe('STOPPED');
      expect(stopAgain.status).toBe(HTTP_CONFLICT);
    },
    TEST_TIMEOUT_MS,
  );
});
