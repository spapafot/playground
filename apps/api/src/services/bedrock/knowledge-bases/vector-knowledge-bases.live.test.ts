import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  DataSourceDto,
  IngestionJobDto,
  KnowledgeBaseDto,
} from './knowledge-bases-service.js';

const NAME_PREFIX = 'lc-br-vector';
const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.titan-embed-text-v2:0';
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 30;
const TEST_TIMEOUT_MS = 60_000;

const app = liveApp();
const cleanups: Array<() => Promise<unknown>> = [];

function send(path: string, method: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<T>(path: string): Promise<T> {
  return (await (await app.request(path)).json()) as T;
}

async function poll<T>(read: () => Promise<T>, isDone: (value: T) => boolean): Promise<T> {
  let value = await read();
  for (let attempt = 0; attempt < POLL_ATTEMPTS && !isDone(value); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    value = await read();
  }
  return value;
}

async function createRole(roleName: string): Promise<string> {
  const response = await send('/api/bedrock/service-roles', 'POST', { roleName });
  cleanups.push(async () => app.request(`/api/iam/roles/${roleName}`, { method: 'DELETE' }));
  return ((await response.json()) as { role: { arn: string } }).role.arn;
}

async function createBucket(name: string): Promise<void> {
  expect((await send('/api/s3/buckets', 'POST', { name })).status).toBe(201);
  cleanups.push(async () => {
    await send(`/api/s3/buckets/${name}/empty`, 'POST');
    await send(`/api/s3/buckets/${name}`, 'DELETE');
  });
  await app.request(`/api/s3/buckets/${name}/object?key=${encodeURIComponent('docs/cats.txt')}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'text/plain' },
    body: 'Cats sleep for sixteen hours a day.',
  });
}

/** The knowledge base goes first: its vectors are deleted from the index. */
function deleteWithStore({ id, vectorStore }: KnowledgeBaseDto): void {
  cleanups.push(async () => {
    await send(`/api/bedrock/knowledge-bases/${id}`, 'DELETE');
    await poll(
      async () => (await app.request(`/api/bedrock/knowledge-bases/${id}`)).status,
      (status) => status === 404,
    );
    const bucketPath = `/api/s3/vector-buckets/${vectorStore?.vectorBucketName}`;
    await send(`${bucketPath}/indexes/${vectorStore?.indexName}`, 'DELETE');
    await send(bucketPath, 'DELETE');
  });
}

async function vectorBucketNames(): Promise<string[]> {
  const { buckets } = await readJson<{ buckets: { name: string }[] }>('/api/s3/vector-buckets');
  return buckets.map(({ name }) => name).sort();
}

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
}, TEST_TIMEOUT_MS);

describeLive('Bedrock knowledge bases with a vector store against the emulator', () => {
  it(
    'should create the vector store, keep the ingestion settings and sync the documents',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      await createBucket(name);
      const roleArn = await createRole(`${name}-role`);
      const chunking = { strategy: 'FIXED_SIZE', maxTokens: 200, overlapPercentage: 10 };

      // Act
      const created = await send('/api/bedrock/knowledge-bases', 'POST', {
        type: 'VECTOR',
        name,
        roleArn,
        embeddingModelArn: MODEL_ARN,
        embeddingDimensions: 256,
        vectorStore: { method: 'QUICK_CREATE', dimension: 256 },
      });
      const { knowledgeBase } = (await created.json()) as { knowledgeBase: KnowledgeBaseDto };
      deleteWithStore(knowledgeBase);
      const sourcesPath = `/api/bedrock/knowledge-bases/${knowledgeBase.id}/data-sources`;
      const added = await send(sourcesPath, 'POST', {
        name: 'docs',
        s3Uri: `s3://${name}/docs/`,
        chunking,
      });
      const { dataSource } = (await added.json()) as { dataSource: DataSourceDto };
      const jobsPath = `${sourcesPath}/${dataSource.id}/ingestion-jobs`;
      await poll(
        async () => (await send(jobsPath, 'POST', {})).status,
        (status) => status === 201,
      );
      const { ingestionJobs } = await poll(
        () => readJson<{ ingestionJobs: IngestionJobDto[] }>(jobsPath),
        (body) => body.ingestionJobs.every(({ status }) => /COMPLETE|FAILED/.test(status)),
      );

      // Assert
      expect(created.status).toBe(201);
      expect(knowledgeBase).toMatchObject({
        type: 'VECTOR',
        embeddingDimensions: 256,
        vectorStore: { type: 'S3_VECTORS', indexName: 'bedrock-knowledge-base-default-index' },
      });
      expect(dataSource).toMatchObject({ type: 'S3', chunking, parsing: null });
      expect(ingestionJobs[0]).toMatchObject({
        status: 'COMPLETE',
        statistics: { newDocumentsIndexed: 1, documentsFailed: 0 },
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should leave no vector store behind when the name of the knowledge base is taken',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const roleArn = await createRole(`${name}-role`);
      const body = {
        type: 'VECTOR',
        name,
        roleArn,
        embeddingModelArn: MODEL_ARN,
        vectorStore: { method: 'QUICK_CREATE', dimension: 1024 },
      };
      const first = await send('/api/bedrock/knowledge-bases', 'POST', body);
      deleteWithStore(((await first.json()) as { knowledgeBase: KnowledgeBaseDto }).knowledgeBase);
      const before = await vectorBucketNames();

      // Act
      const second = await send('/api/bedrock/knowledge-bases', 'POST', body);

      // Assert
      expect(second.status).toBe(409);
      expect(await vectorBucketNames()).toEqual(before);
    },
    TEST_TIMEOUT_MS,
  );
});
