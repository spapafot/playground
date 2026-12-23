import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CreationTemplate } from './templates-service.js';

const NAME_PREFIX = 'lc-ecr-template';
const TEMPLATES_PATH = '/api/ecr/registry/creation-templates';

const app = liveApp();
const createdPrefixes: string[] = [];

function send(path: string, method: string, body?: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

async function readTemplate(prefix: string): Promise<CreationTemplate> {
  const response = await send(`${TEMPLATES_PATH}/${prefix}`, 'GET');
  return ((await response.json()) as { creationTemplate: CreationTemplate }).creationTemplate;
}

afterAll(async () => {
  for (const prefix of createdPrefixes) await send(`${TEMPLATES_PATH}/${prefix}`, 'DELETE');
});

describeLive('ECR repository creation templates against the emulator', () => {
  it('should store every setting of a template, and clear them again', async () => {
    // Arrange
    const prefix = uniqueName(NAME_PREFIX);
    createdPrefixes.push(prefix);
    const settings = {
      description: 'Live test',
      appliedFor: ['PULL_THROUGH_CACHE', 'CREATE_ON_PUSH'],
      tagMutability: 'IMMUTABLE',
      exclusionFilters: ['latest*'],
      encryptionType: 'KMS',
      repositoryPolicy: '{"Version":"2012-10-17","Statement":[]}',
      lifecyclePolicy: '{"rules":[]}',
      tags: { team: 'probe' },
    };
    const cleared = {
      description: '',
      appliedFor: ['REPLICATION'],
      tagMutability: 'MUTABLE',
      exclusionFilters: [],
      encryptionType: 'AES256',
      repositoryPolicy: null,
      lifecyclePolicy: null,
      tags: {},
    };

    // Act
    const created = await send(TEMPLATES_PATH, 'POST', { prefix, ...settings });
    const again = await send(TEMPLATES_PATH, 'POST', { prefix, ...settings });
    const stored = await readTemplate(prefix);
    const update = { ...cleared, loaded: stored };
    const updated = await send(`${TEMPLATES_PATH}/${prefix}`, 'PUT', update);
    const afterUpdate = await readTemplate(prefix);
    const updatedFromOldState = await send(`${TEMPLATES_PATH}/${prefix}`, 'PUT', update);

    // Assert
    expect(created.status).toBe(201);
    expect(again.status).toBe(409);
    expect(stored).toMatchObject({ prefix, ...settings });
    expect(updated.status).toBe(204);
    expect(afterUpdate).toMatchObject({ prefix, ...cleared });
    expect(updatedFromOldState.status).toBe(409);
  });

  it('should answer 404 for a template that was deleted', async () => {
    // Arrange
    const prefix = uniqueName(NAME_PREFIX);
    createdPrefixes.push(prefix);
    await send(TEMPLATES_PATH, 'POST', {
      prefix,
      appliedFor: ['REPLICATION'],
      tagMutability: 'MUTABLE',
    });

    // Act
    const deleted = await send(`${TEMPLATES_PATH}/${prefix}`, 'DELETE');
    const read = await send(`${TEMPLATES_PATH}/${prefix}`, 'GET');
    const deletedAgain = await send(`${TEMPLATES_PATH}/${prefix}`, 'DELETE');

    // Assert
    expect(deleted.status).toBe(204);
    expect(read.status).toBe(404);
    expect(deletedAgain.status).toBe(404);
  });
});
