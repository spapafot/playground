import {
  BedrockAgentClient,
  ConflictException,
  CreateDataSourceCommand,
  CreateKnowledgeBaseCommand,
  DeleteDataSourceCommand,
  DeleteKnowledgeBaseCommand,
  GetDataSourceCommand,
  GetIngestionJobCommand,
  GetKnowledgeBaseCommand,
  ListDataSourcesCommand,
  ListIngestionJobsCommand,
  ListKnowledgeBasesCommand,
  ListTagsForResourceCommand,
  ResourceNotFoundException,
  StartIngestionJobCommand,
  StopIngestionJobCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateKnowledgeBaseCommand,
} from '@aws-sdk/client-bedrock-agent';
import { HeadBucketCommand, NotFound, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createKnowledgeBasesRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createKnowledgeBasesRoutes(createTestBedrockContext()));

const KB_ID = 'KB12345678';
const KB_ARN = `arn:aws:bedrock:us-east-1:000000000000:knowledge-base/${KB_ID}`;
const DS_ID = 'DS12345678';
const JOB_ID = 'JOB1234567';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/AmazonBedrockExecutionRoleForKnowledgeBase_ab12';
const MANAGED_CONFIGURATION = {
  type: 'MANAGED' as const,
  managedKnowledgeBaseConfiguration: { embeddingModelType: 'MANAGED' as const },
};
const CREATED_AT = new Date('2026-11-20T10:00:00.000Z');
const UPDATED_AT = new Date('2026-11-20T10:05:00.000Z');

function knowledgeBase(overrides: Record<string, unknown> = {}) {
  return {
    knowledgeBaseId: KB_ID,
    name: 'lc-kb',
    knowledgeBaseArn: KB_ARN,
    roleArn: ROLE_ARN,
    knowledgeBaseConfiguration: MANAGED_CONFIGURATION,
    status: 'ACTIVE' as const,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function dataSource(overrides: Record<string, unknown> = {}) {
  return {
    knowledgeBaseId: KB_ID,
    dataSourceId: DS_ID,
    name: 'lc-kb-data-source',
    status: 'AVAILABLE' as const,
    dataSourceConfiguration: {
      type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR' as const,
      managedKnowledgeBaseConnectorConfiguration: {},
      s3Configuration: { bucketArn: 'arn:aws:s3:::lc-docs', inclusionPrefixes: ['docs/'] },
    },
    dataDeletionPolicy: 'DELETE' as const,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function ingestionJob(overrides: Record<string, unknown> = {}) {
  return {
    knowledgeBaseId: KB_ID,
    dataSourceId: DS_ID,
    ingestionJobId: JOB_ID,
    status: 'COMPLETE' as const,
    startedAt: new Date('2026-11-20T10:10:00.000Z'),
    updatedAt: new Date('2026-11-20T10:10:01.000Z'),
    statistics: {
      numberOfDocumentsScanned: 2,
      numberOfMetadataDocumentsScanned: 0,
      numberOfNewDocumentsIndexed: 2,
      numberOfModifiedDocumentsIndexed: 0,
      numberOfMetadataDocumentsModified: 0,
      numberOfDocumentsDeleted: 0,
      numberOfDocumentsFailed: 0,
      numberOfDocumentsSkipped: 0,
    },
    ...overrides,
  };
}

const JOB_DTO = {
  id: JOB_ID,
  knowledgeBaseId: KB_ID,
  dataSourceId: DS_ID,
  description: null,
  status: 'COMPLETE',
  startedAt: '2026-11-20T10:10:00.000Z',
  updatedAt: '2026-11-20T10:10:01.000Z',
  failureReasons: [],
  statistics: {
    documentsScanned: 2,
    metadataDocumentsScanned: 0,
    newDocumentsIndexed: 2,
    modifiedDocumentsIndexed: 0,
    metadataDocumentsModified: 0,
    documentsDeleted: 0,
    documentsFailed: 0,
    documentsSkipped: 0,
  },
};

function notFound(message: string) {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

beforeEach(() => {
  agentMock.reset();
  s3Mock.reset();
  s3Mock.on(HeadBucketCommand).resolves({});
});

describe('Bedrock knowledge bases routes', () => {
  describe('GET /knowledge-bases', () => {
    it('should add the type, creation time, data source count and last sync to each summary', async () => {
      // Arrange
      agentMock
        .on(ListKnowledgeBasesCommand)
        .resolvesOnce({
          knowledgeBaseSummaries: [
            { knowledgeBaseId: KB_ID, name: 'lc-kb', status: 'ACTIVE', updatedAt: UPDATED_AT },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ knowledgeBaseSummaries: [] });
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock.on(ListDataSourcesCommand).resolves({
        dataSourceSummaries: [
          {
            knowledgeBaseId: KB_ID,
            dataSourceId: DS_ID,
            name: 'one',
            status: 'AVAILABLE',
            updatedAt: UPDATED_AT,
          },
          {
            knowledgeBaseId: KB_ID,
            dataSourceId: 'DS22222222',
            name: 'two',
            status: 'AVAILABLE',
            updatedAt: UPDATED_AT,
          },
        ],
      });
      agentMock
        .on(ListIngestionJobsCommand, { dataSourceId: DS_ID })
        .resolves({ ingestionJobSummaries: [ingestionJob()] });
      agentMock.on(ListIngestionJobsCommand, { dataSourceId: 'DS22222222' }).resolves({
        ingestionJobSummaries: [],
      });
      agentMock.on(GetIngestionJobCommand).resolves({
        ingestionJob: ingestionJob({ failureReasons: ['One file was too large.'] }),
      });

      // Act
      const response = await callRoute(routes, '/knowledge-bases');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        knowledgeBases: [
          {
            id: KB_ID,
            name: 'lc-kb',
            description: null,
            status: 'ACTIVE',
            type: 'MANAGED',
            updatedAt: '2026-11-20T10:05:00.000Z',
            createdAt: '2026-11-20T10:00:00.000Z',
            arn: KB_ARN,
            dataSourceCount: 2,
            lastSyncedAt: '2026-11-20T10:10:00.000Z',
            lastSyncWarningCount: 1,
          },
        ],
      });
      expect(agentMock.commandCalls(ListIngestionJobsCommand)[0]?.args[0].input).toMatchObject({
        sortBy: { attribute: 'STARTED_AT', order: 'DESCENDING' },
        maxResults: 1,
      });
    });

    it('should leave out a knowledge base that finished deleting while the list was read', async () => {
      // Arrange
      agentMock.on(ListKnowledgeBasesCommand).resolves({
        knowledgeBaseSummaries: [
          { knowledgeBaseId: KB_ID, name: 'gone', status: 'DELETING', updatedAt: UPDATED_AT },
        ],
      });
      agentMock.on(GetKnowledgeBaseCommand).rejects(notFound('KnowledgeBase is not found.'));
      agentMock.on(ListDataSourcesCommand).rejects(notFound('KnowledgeBase is not found.'));

      // Act
      const response = await callRoute(routes, '/knowledge-bases');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ knowledgeBases: [] });
    });

    it('should report no last sync for a knowledge base without data sources', async () => {
      // Arrange
      agentMock.on(ListKnowledgeBasesCommand).resolves({
        knowledgeBaseSummaries: [
          { knowledgeBaseId: KB_ID, name: 'lc-kb', status: 'CREATING', updatedAt: UPDATED_AT },
        ],
      });
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock.on(ListDataSourcesCommand).resolves({ dataSourceSummaries: [] });

      // Act
      const response = await callRoute(routes, '/knowledge-bases');

      // Assert
      expect(response.body?.knowledgeBases).toEqual([
        expect.objectContaining({
          dataSourceCount: 0,
          lastSyncedAt: null,
          lastSyncWarningCount: null,
        }),
      ]);
    });
  });

  describe('POST /knowledge-bases', () => {
    it('should create a managed knowledge base with a managed embedding model and answer 201', async () => {
      // Arrange
      agentMock
        .on(CreateKnowledgeBaseCommand)
        .resolves({ knowledgeBase: knowledgeBase({ status: 'CREATING', description: 'Docs' }) });

      // Act
      const response = await callRoute(routes, '/knowledge-bases', 'POST', {
        type: 'MANAGED',
        name: 'lc-kb',
        description: 'Docs',
        roleArn: ROLE_ARN,
        tags: { team: 'docs' },
        dataSourceS3Uri: 's3://lc-docs/docs/',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        knowledgeBase: {
          id: KB_ID,
          name: 'lc-kb',
          arn: KB_ARN,
          description: 'Docs',
          status: 'CREATING',
          type: 'MANAGED',
          roleArn: ROLE_ARN,
          embeddingModelType: 'MANAGED',
          embeddingModelArn: null,
          embeddingDimensions: null,
          vectorStore: null,
          createdAt: '2026-11-20T10:00:00.000Z',
          updatedAt: '2026-11-20T10:05:00.000Z',
          failureReasons: [],
        },
      });
      expect(agentMock.commandCalls(CreateKnowledgeBaseCommand)[0]?.args[0].input).toEqual({
        name: 'lc-kb',
        description: 'Docs',
        roleArn: ROLE_ARN,
        knowledgeBaseConfiguration: MANAGED_CONFIGURATION,
        tags: { team: 'docs' },
      });
    });

    it.each([
      { type: 'MANAGED' },
      {
        type: 'VECTOR',
        embeddingModelArn: 'arn:aws:bedrock:us-east-1::foundation-model/amazon.titan-embed-text-v1',
        vectorStore: { method: 'QUICK_CREATE', dimension: 1536 },
      },
    ])(
      'should create nothing when the bucket of the first data source does not exist ($type)',
      async (settings) => {
        // Arrange
        s3Mock
          .on(HeadBucketCommand, { Bucket: 'lc-dosc' })
          .rejects(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }));

        // Act
        const response = await callRoute(routes, '/knowledge-bases', 'POST', {
          ...settings,
          name: 'lc-kb',
          roleArn: ROLE_ARN,
          dataSourceS3Uri: 's3://lc-dosc/docs/',
        });

        // Assert
        expect(response).toMatchObject({
          status: 400,
          body: { error: { code: 'NoSuchLocationBucket' } },
        });
        expect(agentMock.calls()).toHaveLength(0);
      },
    );

    it('should leave out an empty description and empty tags, which the emulator refuses', async () => {
      // Arrange
      agentMock.on(CreateKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });

      // Act
      await callRoute(routes, '/knowledge-bases', 'POST', {
        type: 'MANAGED',
        name: 'lc-kb',
        description: '',
        roleArn: ROLE_ARN,
        tags: {},
      });

      // Assert
      const input = agentMock.commandCalls(CreateKnowledgeBaseCommand)[0]?.args[0].input;
      expect(input?.description).toBeUndefined();
      expect(input?.tags).toBeUndefined();
    });

    it.each([
      ['bad name!', 'a space and a symbol'],
      ['-lc-kb', 'a leading hyphen'],
      ['lc--kb', 'two special characters in a row'],
      ['a'.repeat(101), 'more than 100 characters'],
    ])('should refuse the name %s (%s)', async (name) => {
      // Act
      const response = await callRoute(routes, '/knowledge-bases', 'POST', {
        type: 'MANAGED',
        name,
        roleArn: ROLE_ARN,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(agentMock.commandCalls(CreateKnowledgeBaseCommand)).toHaveLength(0);
    });

    it('should refuse a role that is not an IAM role ARN', async () => {
      // Act
      const response = await callRoute(routes, '/knowledge-bases', 'POST', {
        type: 'MANAGED',
        name: 'lc-kb',
        roleArn: 'my-role',
      });

      // Assert
      expect(response.status).toBe(400);
    });

    it('should answer 409 for a duplicate name', async () => {
      // Arrange
      agentMock.on(CreateKnowledgeBaseCommand).rejects(
        new ConflictException({
          message: 'A knowledge base with the name lc-kb already exists.',
          $metadata: { httpStatusCode: 409 },
        }),
      );

      // Act
      const response = await callRoute(routes, '/knowledge-bases', 'POST', {
        type: 'MANAGED',
        name: 'lc-kb',
        roleArn: ROLE_ARN,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ConflictException' } });
    });
  });

  describe('GET /knowledge-bases/:id', () => {
    it('should answer 404 for a missing knowledge base', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).rejects(notFound('KnowledgeBase is not found.'));

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}`);

      // Assert
      expect(response.status).toBe(404);
    });

    it('should return the failure reasons of a failed knowledge base', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({
        knowledgeBase: knowledgeBase({
          status: 'FAILED',
          failureReasons: ['The role is invalid.'],
        }),
      });

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}`);

      // Assert
      expect(response.body?.knowledgeBase).toMatchObject({
        status: 'FAILED',
        failureReasons: ['The role is invalid.'],
      });
    });
  });

  describe('PATCH /knowledge-bases/:id', () => {
    it('should send the current configuration back, as UpdateKnowledgeBase requires', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock
        .on(UpdateKnowledgeBaseCommand)
        .resolves({ knowledgeBase: knowledgeBase({ name: 'lc-kb-2', status: 'UPDATING' }) });

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}`, 'PATCH', {
        name: 'lc-kb-2',
        description: '',
        roleArn: ROLE_ARN,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body?.knowledgeBase).toMatchObject({ name: 'lc-kb-2', status: 'UPDATING' });
      expect(agentMock.commandCalls(UpdateKnowledgeBaseCommand)[0]?.args[0].input).toEqual({
        knowledgeBaseId: KB_ID,
        name: 'lc-kb-2',
        description: undefined,
        roleArn: ROLE_ARN,
        knowledgeBaseConfiguration: MANAGED_CONFIGURATION,
        storageConfiguration: undefined,
      });
    });

    it('should keep the fields that the input leaves out', async () => {
      // Arrange
      agentMock
        .on(GetKnowledgeBaseCommand)
        .resolves({ knowledgeBase: knowledgeBase({ description: 'Changed elsewhere' }) });
      agentMock.on(UpdateKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });

      // Act
      await callRoute(routes, `/knowledge-bases/${KB_ID}`, 'PATCH', { name: 'lc-kb-2' });

      // Assert
      expect(agentMock.commandCalls(UpdateKnowledgeBaseCommand)[0]?.args[0].input).toMatchObject({
        name: 'lc-kb-2',
        description: 'Changed elsewhere',
        roleArn: ROLE_ARN,
      });
    });
  });

  describe('DELETE /knowledge-bases/:id', () => {
    it('should delete the knowledge base and answer 204', async () => {
      // Arrange
      agentMock
        .on(DeleteKnowledgeBaseCommand)
        .resolves({ knowledgeBaseId: KB_ID, status: 'DELETING' });

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(agentMock.commandCalls(DeleteKnowledgeBaseCommand)[0]?.args[0].input).toEqual({
        knowledgeBaseId: KB_ID,
      });
    });
  });

  describe('tags', () => {
    it('should read the tags by the knowledge base ARN', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock.on(ListTagsForResourceCommand).resolves({ tags: { team: 'docs' } });

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/tags`);

      // Assert
      expect(response.body).toEqual({ tags: { team: 'docs' } });
      expect(agentMock.commandCalls(ListTagsForResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: KB_ARN,
      });
    });

    it('should untag removed keys and tag only new or changed ones', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock
        .on(ListTagsForResourceCommand)
        .resolves({ tags: { keep: 'same', change: 'old', remove: 'x' } });
      agentMock.on(TagResourceCommand).resolves({});
      agentMock.on(UntagResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/tags`, 'PUT', {
        tags: { keep: 'same', change: 'new', add: 'yes' },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(agentMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: KB_ARN,
        tagKeys: ['remove'],
      });
      expect(agentMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: KB_ARN,
        tags: { change: 'new', add: 'yes' },
      });
    });

    it('should call neither TagResource nor UntagResource when nothing changed', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock.on(ListTagsForResourceCommand).resolves({ tags: { keep: 'same' } });

      // Act
      await callRoute(routes, `/knowledge-bases/${KB_ID}/tags`, 'PUT', { tags: { keep: 'same' } });

      // Assert
      expect(agentMock.commandCalls(TagResourceCommand)).toHaveLength(0);
      expect(agentMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    });
  });

  describe('data sources', () => {
    it('should list the data sources with their S3 location and last sync', async () => {
      // Arrange
      agentMock.on(ListDataSourcesCommand).resolves({
        dataSourceSummaries: [
          {
            knowledgeBaseId: KB_ID,
            dataSourceId: DS_ID,
            name: 'lc-kb-data-source',
            status: 'AVAILABLE',
            updatedAt: UPDATED_AT,
          },
        ],
      });
      agentMock.on(GetDataSourceCommand).resolves({ dataSource: dataSource() });
      agentMock.on(ListIngestionJobsCommand).resolves({ ingestionJobSummaries: [ingestionJob()] });
      agentMock.on(GetIngestionJobCommand).resolves({ ingestionJob: ingestionJob() });

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        dataSources: [
          {
            id: DS_ID,
            knowledgeBaseId: KB_ID,
            name: 'lc-kb-data-source',
            description: null,
            status: 'AVAILABLE',
            type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR',
            s3Uri: 's3://lc-docs/docs/',
            bucketOwnerAccountId: null,
            dataDeletionPolicy: 'DELETE',
            chunking: null,
            parsing: null,
            kmsKeyArn: null,
            createdAt: '2026-11-20T10:00:00.000Z',
            updatedAt: '2026-11-20T10:05:00.000Z',
            failureReasons: [],
            latestIngestionJob: JOB_DTO,
          },
        ],
      });
    });

    it('should leave out a data source that finished deleting while the list was read', async () => {
      // Arrange
      agentMock.on(ListDataSourcesCommand).resolves({
        dataSourceSummaries: [
          {
            knowledgeBaseId: KB_ID,
            dataSourceId: DS_ID,
            name: 'gone',
            status: 'DELETING',
            updatedAt: UPDATED_AT,
          },
        ],
      });
      agentMock.on(GetDataSourceCommand).rejects(notFound('DataSource is not found.'));
      agentMock.on(ListIngestionJobsCommand).rejects(notFound('DataSource is not found.'));

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`);

      // Assert
      expect(response.body).toEqual({ dataSources: [] });
    });

    it('should create a managed connector data source with the S3 path as its inclusion prefix', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock.on(CreateDataSourceCommand).resolves({ dataSource: dataSource() });

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`, 'POST', {
        type: 'S3',
        name: 'lc-kb-data-source',
        s3Uri: 's3://lc-docs/docs/',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body?.dataSource).toMatchObject({ id: DS_ID, s3Uri: 's3://lc-docs/docs/' });
      expect(agentMock.commandCalls(CreateDataSourceCommand)[0]?.args[0].input).toEqual({
        knowledgeBaseId: KB_ID,
        name: 'lc-kb-data-source',
        description: undefined,
        dataDeletionPolicy: undefined,
        dataSourceConfiguration: {
          type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR',
          managedKnowledgeBaseConnectorConfiguration: {},
          s3Configuration: { bucketArn: 'arn:aws:s3:::lc-docs', inclusionPrefixes: ['docs/'] },
        },
      });
    });

    it('should send no inclusion prefix for a whole bucket', async () => {
      // Arrange
      agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: knowledgeBase() });
      agentMock.on(CreateDataSourceCommand).resolves({ dataSource: dataSource() });

      // Act
      await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`, 'POST', {
        type: 'S3',
        name: 'lc-kb-data-source',
        s3Uri: 's3://lc-docs/',
        dataDeletionPolicy: 'RETAIN',
      });

      // Assert
      const input = agentMock.commandCalls(CreateDataSourceCommand)[0]?.args[0].input;
      expect(input?.dataSourceConfiguration?.s3Configuration).toEqual({
        bucketArn: 'arn:aws:s3:::lc-docs',
        inclusionPrefixes: undefined,
      });
      expect(input?.dataDeletionPolicy).toBe('RETAIN');
    });

    it('should refuse a bucket that does not exist', async () => {
      // Arrange
      s3Mock
        .on(HeadBucketCommand, { Bucket: 'lc-dosc' })
        .rejects(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }));

      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`, 'POST', {
        type: 'S3',
        name: 'lc-kb-data-source',
        s3Uri: 's3://lc-dosc/docs/',
      });

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: {
          error: { code: 'NoSuchLocationBucket', message: 'The bucket lc-dosc does not exist.' },
        },
      });
      expect(agentMock.commandCalls(CreateDataSourceCommand)).toHaveLength(0);
    });

    it('should refuse a source that is not an S3 URI', async () => {
      // Act
      const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`, 'POST', {
        type: 'S3',
        name: 'lc-kb-data-source',
        s3Uri: 'https://example.com/docs',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(agentMock.commandCalls(CreateDataSourceCommand)).toHaveLength(0);
    });

    it('should read one data source and delete it', async () => {
      // Arrange
      agentMock
        .on(GetDataSourceCommand)
        .resolves({ dataSource: dataSource({ description: 'HR' }) });
      agentMock
        .on(DeleteDataSourceCommand)
        .resolves({ knowledgeBaseId: KB_ID, dataSourceId: DS_ID, status: 'DELETING' });
      const path = `/knowledge-bases/${KB_ID}/data-sources/${DS_ID}`;

      // Act
      const read = await callRoute(routes, path);
      const deleted = await callRoute(routes, path, 'DELETE');

      // Assert
      expect(read.body?.dataSource).toMatchObject({
        description: 'HR',
        s3Uri: 's3://lc-docs/docs/',
      });
      expect(deleted.status).toBe(204);
      expect(agentMock.commandCalls(DeleteDataSourceCommand)[0]?.args[0].input).toEqual({
        knowledgeBaseId: KB_ID,
        dataSourceId: DS_ID,
      });
    });
  });

  describe('ingestion jobs', () => {
    const jobsPath = `/knowledge-bases/${KB_ID}/data-sources/${DS_ID}/ingestion-jobs`;

    it('should list every sync newest first with its failure reasons', async () => {
      // Arrange
      agentMock
        .on(ListIngestionJobsCommand)
        .resolvesOnce({ ingestionJobSummaries: [ingestionJob()], nextToken: 'page-2' })
        .resolvesOnce({ ingestionJobSummaries: [ingestionJob({ ingestionJobId: 'JOB0000001' })] });
      agentMock.on(GetIngestionJobCommand).callsFake((input: { ingestionJobId: string }) => ({
        ingestionJob: ingestionJob({ ingestionJobId: input.ingestionJobId, failureReasons: ['x'] }),
      }));

      // Act
      const response = await callRoute(routes, jobsPath);

      // Assert
      const jobs = response.body?.ingestionJobs as Array<{ id: string; failureReasons: string[] }>;
      expect(jobs.map((job) => job.id)).toEqual([JOB_ID, 'JOB0000001']);
      expect(jobs[0]?.failureReasons).toEqual(['x']);
      expect(agentMock.commandCalls(ListIngestionJobsCommand)[1]?.args[0].input).toMatchObject({
        sortBy: { attribute: 'STARTED_AT', order: 'DESCENDING' },
        nextToken: 'page-2',
      });
    });

    it('should start a sync and answer 201', async () => {
      // Arrange
      agentMock
        .on(StartIngestionJobCommand)
        .resolves({ ingestionJob: ingestionJob({ status: 'STARTING' }) });

      // Act
      const response = await callRoute(routes, jobsPath, 'POST', {});

      // Assert
      expect(response.status).toBe(201);
      expect(response.body?.ingestionJob).toMatchObject({ id: JOB_ID, status: 'STARTING' });
      expect(agentMock.commandCalls(StartIngestionJobCommand)[0]?.args[0].input).toEqual({
        knowledgeBaseId: KB_ID,
        dataSourceId: DS_ID,
        description: undefined,
      });
    });

    it('should answer 409 when a sync is already running', async () => {
      // Arrange
      agentMock.on(StartIngestionJobCommand).rejects(
        new ConflictException({
          message: 'Ingestion job is already in progress.',
          $metadata: { httpStatusCode: 409 },
        }),
      );

      // Act
      const response = await callRoute(routes, jobsPath, 'POST', {});

      // Assert
      expect(response.status).toBe(409);
    });

    it('should stop a running sync', async () => {
      // Arrange
      agentMock
        .on(StopIngestionJobCommand)
        .resolves({ ingestionJob: ingestionJob({ status: 'STOPPING' }) });

      // Act
      const response = await callRoute(routes, `${jobsPath}/${JOB_ID}/stop`, 'POST');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body?.ingestionJob).toMatchObject({ status: 'STOPPING' });
      expect(agentMock.commandCalls(StopIngestionJobCommand)[0]?.args[0].input).toEqual({
        knowledgeBaseId: KB_ID,
        dataSourceId: DS_ID,
        ingestionJobId: JOB_ID,
      });
    });
  });
});
