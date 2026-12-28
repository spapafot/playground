import {
  CreateDataSourceCommand,
  type DataSource,
  GetDataSourceCommand,
} from '@aws-sdk/client-bedrock-agent';
import { GetRolePolicyCommand } from '@aws-sdk/client-iam';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveBedrockContext } from '../bedrock-live-context.js';
import type { DocumentDto } from './documents-service.js';
import type {
  DataSourceDto,
  IngestionJobDto,
  KnowledgeBaseDto,
} from './knowledge-bases-service.js';
import {
  allowLiveCollection,
  createLiveCollection,
  createLiveCollectionIndex,
  deleteLiveCollection,
} from './live-collection.js';
import type { GeneratedResponseDto, RetrievedChunkDto } from './retrieval-service.js';

const NAME_PREFIX = 'lc-br-vector';
const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.titan-embed-text-v2:0';
const TEXT_MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0';
const DOCUMENT_TEXT = 'Cats sleep for sixteen hours a day.';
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
    body: DOCUMENT_TEXT,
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
    if (!vectorStore) return;
    const bucketPath = `/api/s3/vector-buckets/${vectorStore.vectorBucketName}`;
    await send(`${bucketPath}/indexes/${vectorStore.indexName}`, 'DELETE');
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

/** Adds the bucket as a data source and waits until its documents are indexed. */
async function syncDocuments(knowledgeBaseId: string, bucketName: string, settings = {}) {
  const sourcesPath = `/api/bedrock/knowledge-bases/${knowledgeBaseId}/data-sources`;
  const added = await send(sourcesPath, 'POST', {
    type: 'S3',
    name: 'docs',
    s3Uri: `s3://${bucketName}/docs/`,
    ...settings,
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
  return { dataSource, ingestionJobs };
}

/** A knowledge base with a new vector store, whose bucket and role have its name. */
async function createVectorKnowledgeBase(name: string): Promise<KnowledgeBaseDto> {
  await createBucket(name);
  const created = await send('/api/bedrock/knowledge-bases', 'POST', {
    type: 'VECTOR',
    name,
    roleArn: await createRole(`${name}-role`),
    embeddingModelArn: MODEL_ARN,
    vectorStore: { method: 'QUICK_CREATE', dimension: 1024 },
  });
  const { knowledgeBase } = (await created.json()) as { knowledgeBase: KnowledgeBaseDto };
  deleteWithStore(knowledgeBase);
  return knowledgeBase;
}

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
      const { dataSource, ingestionJobs } = await syncDocuments(knowledgeBase.id, name, {
        chunking,
      });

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

  it.each([
    { type: 'MANAGED' },
    {
      type: 'VECTOR',
      embeddingModelArn: MODEL_ARN,
      vectorStore: { method: 'QUICK_CREATE', dimension: 1024 },
    },
  ])(
    'should find the passages of a $type knowledge base and cite them in a response',
    async (settings) => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      await createBucket(name);
      const roleArn = await createRole(`${name}-role`);
      const created = await send('/api/bedrock/knowledge-bases', 'POST', {
        ...settings,
        name,
        roleArn,
      });
      const { knowledgeBase } = (await created.json()) as { knowledgeBase: KnowledgeBaseDto };
      deleteWithStore(knowledgeBase);
      const { dataSource } = await syncDocuments(knowledgeBase.id, name);
      const path = `/api/bedrock/knowledge-bases/${knowledgeBase.id}`;
      const query = 'How many hours do cats sleep?';
      const ownSource = {
        filter: {
          key: 'x-amz-bedrock-kb-data-source-id',
          operator: 'equals',
          value: dataSource.id,
        },
      };

      // Act
      const retrieved = await send(`${path}/retrieve`, 'POST', { query, settings: ownSource });
      const fromList = await send(`${path}/retrieve`, 'POST', {
        query,
        settings: { filter: { ...ownSource.filter, operator: 'in', value: [dataSource.id, 5] } },
      });
      const first = await send(`${path}/retrieve-and-generate`, 'POST', {
        query,
        modelArn: TEXT_MODEL_ARN,
      });
      const { response } = (await first.json()) as { response: GeneratedResponseDto };
      const second = await send(`${path}/retrieve-and-generate`, 'POST', {
        query,
        modelArn: TEXT_MODEL_ARN,
        sessionId: response.sessionId,
      });
      const shortened = await send(`${path}/retrieve-and-generate`, 'POST', {
        query,
        modelArn: TEXT_MODEL_ARN,
        generation: { stopSequences: ['hours'], temperature: 0, topP: 0.9 },
        orchestration: { promptTemplate: 'Search for $conversation_history$', maxTokens: 512 },
      });

      // Assert
      const { chunks } = (await retrieved.json()) as { chunks: RetrievedChunkDto[] };
      expect(chunks).toHaveLength(1);
      expect(await fromList.json()).toEqual({ chunks });
      expect(chunks[0]).toMatchObject({
        text: DOCUMENT_TEXT,
        source: `s3://${name}/docs/cats.txt`,
      });
      expect(chunks[0]?.score).toBeGreaterThan(0);
      expect(response.text).toContain(DOCUMENT_TEXT);
      expect(response.citations[0]?.sources[0]?.source).toBe(`s3://${name}/docs/cats.txt`);
      expect((await second.json()) as unknown).toMatchObject({
        response: { sessionId: response.sessionId },
      });
      const { response: cut } = (await shortened.json()) as { response: GeneratedResponseDto };
      expect(cut.text).toMatch(/Cats sleep for sixteen hours$/);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should add documents to a custom data source, find them and delete them',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const knowledgeBase = await createVectorKnowledgeBase(name);
      const path = `/api/bedrock/knowledge-bases/${knowledgeBase.id}`;
      const added = await poll(
        async () => send(`${path}/data-sources`, 'POST', { type: 'CUSTOM', name: 'faq' }),
        ({ status }) => status === 201,
      );
      const { dataSource } = (await added.json()) as { dataSource: DataSourceDto };
      const documentsPath = `${path}/data-sources/${dataSource.id}/documents`;
      const readDocuments = () => readJson<{ documents: DocumentDto[] }>(documentsPath);

      // Act
      const refused = await send(documentsPath, 'POST', {
        documents: [{ source: 'S3', id: 'gone', s3Uri: `s3://${name}/docs/none.txt` }],
      });
      const accepted = await send(documentsPath, 'POST', {
        documents: [
          { source: 'TEXT', id: 'whales', text: 'Whales sing songs under water.' },
          {
            source: 'FILE',
            id: 'dogs',
            mimeType: 'text/html',
            contentBase64: Buffer.from('<p>Dogs bark.</p>').toString('base64'),
          },
          { source: 'S3', id: 'cats', s3Uri: `s3://${name}/docs/cats.txt` },
        ],
      });
      const indexed = await poll(readDocuments, ({ documents }) =>
        documents.every(({ status }) => status === 'INDEXED'),
      );
      const retrieved = await send(`${path}/retrieve`, 'POST', {
        query: 'Which songs do whales sing?',
        settings: {},
      });
      const deleted = await send(`${documentsPath}/delete`, 'POST', {
        dataSourceType: 'CUSTOM',
        ids: ['whales', 'dogs'],
      });
      const remaining = await poll(readDocuments, ({ documents }) => documents.length === 1);

      // Assert
      expect(dataSource).toMatchObject({ type: 'CUSTOM', s3Uri: null, status: 'AVAILABLE' });
      expect(refused.status).toBe(400);
      expect(accepted.status).toBe(201);
      expect(indexed.documents.map(({ id }) => id)).toEqual(['cats', 'dogs', 'whales']);
      const { chunks } = (await retrieved.json()) as { chunks: RetrievedChunkDto[] };
      expect(chunks[0]).toMatchObject({
        text: 'Whales sing songs under water.',
        source: 'whales',
      });
      expect(deleted.status).toBe(204);
      expect(remaining.documents).toMatchObject([{ id: 'cats', status: 'INDEXED' }]);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should take the 11 MB of documents that the form allows for one request',
    async () => {
      // Arrange
      const { id } = await createVectorKnowledgeBase(uniqueName(NAME_PREFIX));
      const path = `/api/bedrock/knowledge-bases/${id}/data-sources`;
      const added = await poll(
        async () => send(path, 'POST', { type: 'CUSTOM', name: 'large' }),
        ({ status }) => status === 201,
      );
      const { dataSource } = (await added.json()) as { dataSource: DataSourceDto };
      const documents = [5, 5, 1].map((megabytes, index) => ({
        source: 'FILE',
        id: `large-${index}`,
        mimeType: 'text/csv',
        contentBase64: Buffer.alloc(megabytes * 1024 * 1024, 'a').toString('base64'),
      }));

      // Act
      const accepted = await send(`${path}/${dataSource.id}/documents`, 'POST', { documents });

      // Assert
      expect(accepted.status).toBe(201);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should add and delete a single file of an Amazon S3 data source',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const knowledgeBase = await createVectorKnowledgeBase(name);
      const { dataSource } = await syncDocuments(knowledgeBase.id, name);
      const documentsPath = `/api/bedrock/knowledge-bases/${knowledgeBase.id}/data-sources/${dataSource.id}/documents`;
      const s3Uri = `s3://${name}/docs/cats.txt`;
      const readDocuments = () => readJson<{ documents: DocumentDto[] }>(documentsPath);
      const synced = await readDocuments();

      // Act
      const deleted = await send(`${documentsPath}/delete`, 'POST', {
        dataSourceType: 'S3',
        ids: [s3Uri],
      });
      const emptied = await poll(readDocuments, ({ documents }) => documents.length === 0);
      const accepted = await send(documentsPath, 'POST', { documents: [{ source: 'S3', s3Uri }] });
      const added = await poll(readDocuments, ({ documents }) =>
        documents.every(({ status }) => status === 'INDEXED'),
      );

      // Assert
      expect(synced.documents).toMatchObject([{ id: s3Uri, status: 'INDEXED' }]);
      expect(deleted.status).toBe(204);
      expect(emptied.documents).toEqual([]);
      expect(accepted.status).toBe(201);
      expect(added.documents).toMatchObject([{ id: s3Uri, status: 'INDEXED' }]);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should change one setting of a data source at a time and keep all others',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const { id: knowledgeBaseId } = await createVectorKnowledgeBase(name);
      const agent = createLiveBedrockContext().agent();
      const created = await agent.send(
        new CreateDataSourceCommand({
          knowledgeBaseId,
          name: 'docs',
          description: 'HR documents',
          dataDeletionPolicy: 'RETAIN',
          dataSourceConfiguration: {
            type: 'S3',
            s3Configuration: {
              bucketArn: `arn:aws:s3:::${name}`,
              inclusionPrefixes: ['docs/'],
              bucketOwnerAccountId: '000000000000',
            },
          },
          vectorIngestionConfiguration: {
            chunkingConfiguration: {
              chunkingStrategy: 'FIXED_SIZE',
              fixedSizeChunkingConfiguration: { maxTokens: 200, overlapPercentage: 10 },
            },
            parsingConfiguration: {
              parsingStrategy: 'BEDROCK_FOUNDATION_MODEL',
              bedrockFoundationModelConfiguration: {
                modelArn: TEXT_MODEL_ARN,
                parsingPrompt: { parsingPromptText: 'Read the tables.' },
                parsingModality: 'MULTIMODAL',
              },
            },
          },
        }),
      );
      const dataSourceId = created.dataSource?.dataSourceId ?? '';
      const path = `/api/bedrock/knowledge-bases/${knowledgeBaseId}/data-sources/${dataSourceId}`;
      async function readStored(): Promise<DataSource> {
        const { dataSource } = await poll(
          () => agent.send(new GetDataSourceCommand({ knowledgeBaseId, dataSourceId })),
          (response) => response.dataSource?.status === 'AVAILABLE',
        );
        return { ...dataSource, updatedAt: undefined } as unknown as DataSource;
      }
      const before = await readStored();
      const { dataSource: opened } = await readJson<{ dataSource: DataSourceDto }>(path);

      // Act
      const renamed = await send(path, 'PATCH', { name: 'hr-docs', description: '' });
      const afterName = await readStored();
      const moved = await send(path, 'PATCH', {
        s3Uri: `s3://${name}/policies/`,
        loaded: { s3Uri: opened.s3Uri },
      });
      const afterMove = await readStored();
      const refused = await send(path, 'PATCH', {
        s3Uri: `s3://${name}/old/`,
        loaded: { s3Uri: opened.s3Uri },
      });
      const parsed = await send(path, 'PATCH', {
        parsing: { ...opened.parsing, prompt: undefined },
        loaded: { parsing: opened.parsing },
      });
      const afterPrompt = await readStored();

      // Assert
      expect([renamed, moved, refused, parsed].map(({ status }) => status)).toEqual([
        200, 200, 409, 200,
      ]);
      expect(afterName).toEqual({ ...before, name: 'hr-docs', description: undefined });
      expect(afterMove).toEqual({
        ...afterName,
        dataSourceConfiguration: {
          type: 'S3',
          s3Configuration: {
            ...before.dataSourceConfiguration?.s3Configuration,
            inclusionPrefixes: ['policies/'],
          },
        },
      });
      expect(afterPrompt).toEqual({
        ...afterMove,
        vectorIngestionConfiguration: {
          ...before.vectorIngestionConfiguration,
          parsingConfiguration: {
            parsingStrategy: 'BEDROCK_FOUNDATION_MODEL',
            bedrockFoundationModelConfiguration: {
              modelArn: TEXT_MODEL_ARN,
              parsingModality: 'MULTIMODAL',
            },
          },
        },
      });
    },
    TEST_TIMEOUT_MS,
  );
});

describeLive('The bucket of a Bedrock data source against the emulator', () => {
  it.each([
    { type: 'MANAGED' },
    {
      type: 'VECTOR',
      embeddingModelArn: MODEL_ARN,
      vectorStore: { method: 'QUICK_CREATE', dimension: 1024 },
    },
  ])(
    'should refuse one that does not exist and count a sync without files ($type)',
    async (settings) => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      await createBucket(name);
      const roleArn = await createRole(`${name}-role`);
      const missing = `s3://${name}-gone/docs/`;
      const knowledgeBase = { ...settings, name, roleArn };
      const storesBefore = await vectorBucketNames();

      // Act
      const refusedCreate = await send('/api/bedrock/knowledge-bases', 'POST', {
        ...knowledgeBase,
        dataSourceS3Uri: missing,
      });
      const storesAfter = await vectorBucketNames();
      const created = await send('/api/bedrock/knowledge-bases', 'POST', {
        ...knowledgeBase,
        dataSourceS3Uri: `s3://${name}/docs/`,
      });
      const { knowledgeBase: stored } = (await created.json()) as {
        knowledgeBase: KnowledgeBaseDto;
      };
      deleteWithStore(stored);
      const { dataSource } = await syncDocuments(stored.id, name);
      const sourcesPath = `/api/bedrock/knowledge-bases/${stored.id}/data-sources`;
      const path = `${sourcesPath}/${dataSource.id}`;
      const refusedAdd = await send(sourcesPath, 'POST', {
        type: 'S3',
        name: 'more',
        s3Uri: missing,
      });
      const refusedEdit = await send(path, 'PATCH', {
        s3Uri: missing,
        loaded: { s3Uri: dataSource.s3Uri },
      });
      const afterRefusal = await readJson<{ dataSource: DataSourceDto }>(path);
      const moved = await send(path, 'PATCH', {
        s3Uri: `s3://${name}/none/`,
        loaded: { s3Uri: dataSource.s3Uri },
      });
      await poll(
        async () => (await send(`${path}/ingestion-jobs`, 'POST', {})).status,
        (status) => status === 201,
      );
      const { ingestionJobs } = await poll(
        () => readJson<{ ingestionJobs: IngestionJobDto[] }>(`${path}/ingestion-jobs`),
        (body) => body.ingestionJobs.every(({ status }) => /COMPLETE|FAILED/.test(status)),
      );

      // Assert
      for (const refused of [refusedCreate, refusedAdd, refusedEdit]) {
        expect(refused.status).toBe(400);
        expect(await refused.json()).toMatchObject({
          error: {
            code: 'NoSuchLocationBucket',
            message: `The bucket ${name}-gone does not exist.`,
          },
        });
      }
      expect(storesAfter).toEqual(storesBefore);
      expect(created.status).toBe(201);
      expect(afterRefusal.dataSource.s3Uri).toBe(`s3://${name}/docs/`);
      expect(moved.status).toBe(200);
      expect(ingestionJobs[0]).toMatchObject({
        status: 'COMPLETE',
        statistics: { documentsScanned: 0, documentsDeleted: 1, documentsFailed: 0 },
      });
    },
    TEST_TIMEOUT_MS,
  );
});

describeLive('Bedrock knowledge bases on OpenSearch Serverless against the emulator', () => {
  const context = createLiveBedrockContext();
  const name = uniqueName('lc-br-os');
  const roleName = `${name}-role`;
  let collection = { id: '', arn: '' };
  let roleArn = '';

  beforeAll(async () => {
    await createBucket(name);
    collection = await createLiveCollection(context, name);
    cleanups.push(() => deleteLiveCollection(context, name, collection.id));
    const created = await send('/api/bedrock/service-roles', 'POST', {
      roleName,
      collectionArn: collection.arn,
    });
    cleanups.push(async () =>
      app.request(`/api/bedrock/service-roles/${roleName}`, { method: 'DELETE' }),
    );
    roleArn = ((await created.json()) as { role: { arn: string } }).role.arn;
  }, TEST_TIMEOUT_MS);

  function create(knowledgeBaseName: string, indexName: string) {
    return send('/api/bedrock/knowledge-bases', 'POST', {
      type: 'VECTOR',
      name: knowledgeBaseName,
      roleArn,
      embeddingModelArn: MODEL_ARN,
      vectorStore: {
        method: 'OPENSEARCH_SERVERLESS',
        collectionArn: collection.arn,
        indexName,
        vectorField: 'embeddings',
        textField: 'text',
        metadataField: 'bedrock-metadata',
      },
    });
  }

  async function createOnCollection(suffix: string, indexName: string): Promise<KnowledgeBaseDto> {
    const response = await create(`${name}-${suffix}`, indexName);
    const { knowledgeBase } = (await response.json()) as { knowledgeBase: KnowledgeBaseDto };
    cleanups.push(async () => send(`/api/bedrock/knowledge-bases/${knowledgeBase.id}`, 'DELETE'));
    return knowledgeBase;
  }

  it(
    'should need the data access policy, write the files to the index and name failed ones',
    async () => {
      // Arrange
      const refused = await create(`${name}-refused`, 'lc-index');
      await createLiveCollectionIndex(context, collection.id, 'lc-index', 1024);
      await allowLiveCollection(context, name, roleArn);

      // Act
      const permissions = await context.iam().send(
        new GetRolePolicyCommand({
          RoleName: roleName,
          PolicyName: `AmazonBedrockOSSPolicyForKnowledgeBase_${collection.id}`,
        }),
      );
      const good = await createOnCollection('good', 'lc-index');
      const synced = await syncDocuments(good.id, name);
      const renamed = await send(`/api/bedrock/knowledge-bases/${good.id}`, 'PATCH', {
        description: 'Edited',
      });
      const found = await send(`/api/bedrock/knowledge-bases/${good.id}/retrieve`, 'POST', {
        query: 'cats sleep',
      });
      const noIndex = await createOnCollection('no-index', 'lc-missing');
      const failed = await syncDocuments(noIndex.id, name);

      // Assert
      expect(refused.status).toBe(400);
      expect(await refused.text()).toContain('status code: 403');
      expect(decodeURIComponent(permissions.PolicyDocument ?? '')).toContain(collection.arn);
      expect(good.vectorStore).toEqual({
        type: 'OPENSEARCH_SERVERLESS',
        vectorBucketName: null,
        indexName: 'lc-index',
        collectionArn: collection.arn,
        fieldMapping: {
          vectorField: 'embeddings',
          textField: 'text',
          metadataField: 'bedrock-metadata',
        },
      });
      expect(synced.ingestionJobs[0]).toMatchObject({
        status: 'COMPLETE',
        statistics: { newDocumentsIndexed: 1, documentsFailed: 0 },
      });
      expect(await renamed.json()).toMatchObject({
        knowledgeBase: { description: 'Edited', vectorStore: good.vectorStore },
      });
      expect(((await found.json()) as { chunks: RetrievedChunkDto[] }).chunks[0]?.text).toBe(
        DOCUMENT_TEXT,
      );
      expect(failed.ingestionJobs[0]).toMatchObject({
        status: 'COMPLETE',
        statistics: { documentsFailed: 1 },
        failureReasons: [expect.stringContaining('could not be written to the vector store')],
      });
    },
    TEST_TIMEOUT_MS,
  );
});
