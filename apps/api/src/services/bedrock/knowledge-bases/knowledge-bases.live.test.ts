import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AgenticAnswerDto } from './agentic-retrieval-service.js';
import type {
  DataSourceDto,
  DataSourceWithSyncDto,
  IngestionJobDto,
  KnowledgeBaseDto,
  KnowledgeBaseSummaryDto,
} from './knowledge-bases-service.js';

const NAME_PREFIX = 'lc-bedrock-knowledge';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 30;
const TEST_TIMEOUT_MS = 60_000;
const FINISHED_SYNC_STATUSES = new Set(['COMPLETE', 'FAILED', 'STOPPED']);

const app = liveApp();
const createdKnowledgeBases: string[] = [];
const createdRoles: string[] = [];
const createdBuckets: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<T>(path: string): Promise<T> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

async function poll<T>(read: () => T | Promise<T>, isDone: (value: T) => boolean): Promise<T> {
  let value = await read();
  for (let attempt = 0; attempt < POLL_ATTEMPTS && !isDone(value); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    value = await read();
  }
  return value;
}

/** A role Bedrock can assume, through the shared route the create form uses. */
async function createRole(name: string): Promise<string> {
  const response = await sendJson('/api/bedrock/service-roles', 'POST', { roleName: name });
  expect(response.status).toBe(201);
  createdRoles.push(name);
  return ((await response.json()) as { role: { arn: string } }).role.arn;
}

async function createBucket(name: string): Promise<void> {
  const response = await sendJson('/api/s3/buckets', 'POST', { name });
  expect(response.status).toBe(201);
  createdBuckets.push(name);
  for (const key of ['docs/leave.txt', 'docs/travel.txt', 'other/ignored.txt']) {
    const upload = await app.request(
      `/api/s3/buckets/${name}/object?key=${encodeURIComponent(key)}`,
      { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: `Text of ${key}.` },
    );
    expect(upload.status).toBe(201);
  }
}

async function createKnowledgeBase(body: Record<string, unknown>): Promise<KnowledgeBaseDto> {
  const response = await sendJson('/api/bedrock/knowledge-bases', 'POST', {
    type: 'MANAGED',
    ...body,
  });
  expect(response.status).toBe(201);
  const { knowledgeBase } = (await response.json()) as { knowledgeBase: KnowledgeBaseDto };
  createdKnowledgeBases.push(knowledgeBase.id);
  return knowledgeBase;
}

function readKnowledgeBase(id: string): Promise<KnowledgeBaseDto> {
  return readJson<{ knowledgeBase: KnowledgeBaseDto }>(`/api/bedrock/knowledge-bases/${id}`).then(
    (body) => body.knowledgeBase,
  );
}

afterAll(async () => {
  for (const id of createdKnowledgeBases) {
    await app.request(`/api/bedrock/knowledge-bases/${id}`, { method: 'DELETE' });
  }
  for (const name of createdRoles) {
    await app.request(`/api/iam/roles/${name}`, { method: 'DELETE' });
  }
  for (const name of createdBuckets) {
    await app.request(`/api/s3/buckets/${name}/empty`, { method: 'POST' });
    await app.request(`/api/s3/buckets/${name}`, { method: 'DELETE' });
  }
}, TEST_TIMEOUT_MS);

describeLive('Bedrock knowledge bases against the emulator', () => {
  it(
    'should create a managed knowledge base, edit it, tag it and delete it',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const roleArn = await createRole(`${name}-role`);
      const otherRoleArn = await createRole(`${name}-role2`);

      // Act
      const created = await createKnowledgeBase({
        name,
        description: 'Playground live test',
        roleArn,
        tags: { team: 'lc' },
      });
      const active = await poll(
        () => readKnowledgeBase(created.id),
        (knowledgeBase) => knowledgeBase.status === 'ACTIVE',
      );
      const patch = await sendJson(`/api/bedrock/knowledge-bases/${created.id}`, 'PATCH', {
        name: `${name}-2`,
        roleArn: otherRoleArn,
      });
      const { knowledgeBase: renamed } = (await patch.json()) as {
        knowledgeBase: KnowledgeBaseDto;
      };
      await poll(
        () => readKnowledgeBase(created.id),
        (knowledgeBase) => knowledgeBase.status === 'ACTIVE',
      );
      const cleared = await sendJson(`/api/bedrock/knowledge-bases/${created.id}`, 'PATCH', {
        description: '',
      });
      const updated = await poll(
        () => readKnowledgeBase(created.id),
        (knowledgeBase) => knowledgeBase.status === 'ACTIVE',
      );
      const putTags = await sendJson(`/api/bedrock/knowledge-bases/${created.id}/tags`, 'PUT', {
        tags: { env: 'test' },
      });
      const { tags } = await readJson<{ tags: Record<string, string> }>(
        `/api/bedrock/knowledge-bases/${created.id}/tags`,
      );
      const { knowledgeBases } = await readJson<{ knowledgeBases: KnowledgeBaseSummaryDto[] }>(
        '/api/bedrock/knowledge-bases',
      );
      const deleted = await app.request(`/api/bedrock/knowledge-bases/${created.id}`, {
        method: 'DELETE',
      });
      const gone = await poll(
        () => app.request(`/api/bedrock/knowledge-bases/${created.id}`),
        (response) => response.status === 404,
      );

      // Assert
      expect(created).toMatchObject({ name, status: 'CREATING', type: 'MANAGED', roleArn });
      expect(active).toMatchObject({ status: 'ACTIVE', embeddingModelType: 'MANAGED' });
      expect(patch.status).toBe(200);
      expect(renamed.description).toBe('Playground live test');
      expect(cleared.status).toBe(200);
      expect(updated).toMatchObject({
        name: `${name}-2`,
        description: null,
        roleArn: otherRoleArn,
        type: 'MANAGED',
      });
      expect(putTags.status).toBe(204);
      expect(tags).toEqual({ env: 'test' });
      expect(knowledgeBases.find((knowledgeBase) => knowledgeBase.id === created.id)).toMatchObject(
        {
          name: `${name}-2`,
          type: 'MANAGED',
          dataSourceCount: 0,
          lastSyncedAt: null,
        },
      );
      expect(deleted.status).toBe(204);
      expect(gone.status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should add an S3 data source, sync it, list the sync and delete the data source',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      await createBucket(name);
      const roleArn = await createRole(`${name}-role`);
      const knowledgeBase = await createKnowledgeBase({ name, roleArn });
      const dataSourcesPath = `/api/bedrock/knowledge-bases/${knowledgeBase.id}/data-sources`;

      // Act
      const createResponse = await sendJson(dataSourcesPath, 'POST', {
        type: 'S3',
        name: `${name}-data-source`,
        s3Uri: `s3://${name}/docs/`,
      });
      const { dataSource } = (await createResponse.json()) as { dataSource: DataSourceDto };
      const jobsPath = `${dataSourcesPath}/${dataSource.id}/ingestion-jobs`;
      const startResponse = await sendJson(jobsPath, 'POST', {});
      const rerunResponse = await sendJson(jobsPath, 'POST', {});
      const jobs = await poll(
        () => readJson<{ ingestionJobs: IngestionJobDto[] }>(jobsPath),
        ({ ingestionJobs }) => ingestionJobs.every((job) => FINISHED_SYNC_STATUSES.has(job.status)),
      );
      const { dataSources } = await readJson<{ dataSources: DataSourceWithSyncDto[] }>(
        dataSourcesPath,
      );
      const { knowledgeBases } = await readJson<{ knowledgeBases: KnowledgeBaseSummaryDto[] }>(
        '/api/bedrock/knowledge-bases',
      );
      const stopFinished = await sendJson(
        `${jobsPath}/${jobs.ingestionJobs[0]?.id ?? ''}/stop`,
        'POST',
        {},
      );
      const deleteResponse = await app.request(`${dataSourcesPath}/${dataSource.id}`, {
        method: 'DELETE',
      });
      const goneDataSource = await poll(
        () => app.request(`${dataSourcesPath}/${dataSource.id}`),
        (response) => response.status === 404,
      );

      // Assert
      expect(createResponse.status).toBe(201);
      expect(dataSource).toMatchObject({
        status: 'AVAILABLE',
        type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR',
        s3Uri: `s3://${name}/docs/`,
      });
      expect(startResponse.status).toBe(201);
      expect(rerunResponse.status).toBe(409);
      expect(jobs.ingestionJobs).toHaveLength(1);
      expect(jobs.ingestionJobs[0]).toMatchObject({
        status: 'COMPLETE',
        statistics: { documentsScanned: 2, newDocumentsIndexed: 2 },
      });
      expect(dataSources).toEqual([
        expect.objectContaining({
          id: dataSource.id,
          latestIngestionJob: expect.objectContaining({ status: 'COMPLETE' }),
        }),
      ]);
      expect(knowledgeBases.find((summary) => summary.id === knowledgeBase.id)).toMatchObject({
        dataSourceCount: 1,
        lastSyncedAt: jobs.ingestionJobs[0]?.startedAt,
        lastSyncWarningCount: 0,
      });
      expect(stopFinished.status).toBe(400);
      expect(deleteResponse.status).toBe(204);
      expect(goneDataSource.status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should search two knowledge bases with an agent and cite the passages of its response',
    async () => {
      // Arrange
      const names = [uniqueName(NAME_PREFIX), uniqueName(NAME_PREFIX)];
      const knowledgeBases = await Promise.all(
        names.map(async (name) => {
          await createBucket(name);
          const roleArn = await createRole(`${name}-role`);
          const { id } = await createKnowledgeBase({ name, roleArn });
          await poll(
            () => readKnowledgeBase(id),
            ({ status }) => status === 'ACTIVE',
          );
          const dataSourcesPath = `/api/bedrock/knowledge-bases/${id}/data-sources`;
          const source = { type: 'S3', name: `${name}-source`, s3Uri: `s3://${name}/docs/` };
          const created = await sendJson(dataSourcesPath, 'POST', source);
          const { dataSource } = (await created.json()) as { dataSource: DataSourceDto };
          const jobsPath = `${dataSourcesPath}/${dataSource.id}/ingestion-jobs`;
          await sendJson(jobsPath, 'POST', {});
          await poll(
            () => readJson<{ ingestionJobs: IngestionJobDto[] }>(jobsPath),
            ({ ingestionJobs }) =>
              ingestionJobs.every(({ status }) => FINISHED_SYNC_STATUSES.has(status)),
          );
          return { id, settings: { numberOfResults: 1 } };
        }),
      );
      const question = { messages: [{ role: 'user', text: 'leave' }], knowledgeBases };
      const path = '/api/bedrock/knowledge-bases/agentic-retrieve';

      // Act
      const generated = await sendJson(path, 'POST', { ...question, generatesResponse: true });
      const { answer } = (await generated.json()) as { answer: AgenticAnswerDto };
      const retrieved = await sendJson(path, 'POST', { ...question, generatesResponse: false });
      const { answer: chunksOnly } = (await retrieved.json()) as { answer: AgenticAnswerDto };

      // Assert
      expect(generated.status).toBe(200);
      expect(answer.steps.map(({ step }) => step)).toEqual(['Planning', 'Retrieval']);
      expect(answer.chunks.map(({ knowledgeBaseId }) => knowledgeBaseId).sort()).toEqual(
        knowledgeBases.map(({ id }) => id).sort(),
      );
      expect(answer.chunks.map(({ source }) => source).sort()).toEqual(
        names.map((name) => `s3://${name}/docs/leave.txt`).sort(),
      );
      expect(answer.response?.citations.map(({ text }) => text)).toEqual([
        'Text of docs/leave.txt.',
        'Text of docs/leave.txt.',
      ]);
      expect(chunksOnly.chunks).toHaveLength(2);
      expect(chunksOnly.response).toBeNull();
    },
    TEST_TIMEOUT_MS,
  );

  it('should answer 404 for a missing knowledge base and 409 for a duplicate name', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const roleArn = await createRole(`${name}-role`);
    await createKnowledgeBase({ name, roleArn });

    // Act
    const missing = await app.request('/api/bedrock/knowledge-bases/ABCDEFGHIJ');
    const duplicate = await sendJson('/api/bedrock/knowledge-bases', 'POST', {
      type: 'MANAGED',
      name,
      roleArn,
    });

    // Assert
    expect(missing.status).toBe(404);
    expect(duplicate.status).toBe(409);
  });
});
