import {
  BedrockAgentClient,
  CreateDataSourceCommand,
  DeleteKnowledgeBaseDocumentsCommand,
  IngestKnowledgeBaseDocumentsCommand,
  type KnowledgeBaseDocumentDetail,
  ListKnowledgeBaseDocumentsCommand,
} from '@aws-sdk/client-bedrock-agent';
import { HeadObjectCommand, NotFound, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createKnowledgeBasesRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createKnowledgeBasesRoutes(createTestBedrockContext()));

const KEY = { knowledgeBaseId: 'KB12345678', dataSourceId: 'DS12345678' };
const DATA_SOURCES_PATH = `/knowledge-bases/${KEY.knowledgeBaseId}/data-sources`;
const DOCUMENTS_PATH = `${DATA_SOURCES_PATH}/${KEY.dataSourceId}/documents`;
const UPDATED_AT = new Date('2026-12-27T10:00:00.000Z');

function customDocument(
  id: string,
  overrides: Partial<KnowledgeBaseDocumentDetail> = {},
): KnowledgeBaseDocumentDetail {
  return {
    ...KEY,
    status: 'INDEXED',
    identifier: { dataSourceType: 'CUSTOM', custom: { id } },
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function sentContents() {
  const { documents } = agentMock.commandCalls(IngestKnowledgeBaseDocumentsCommand)[0]?.args[0]
    .input ?? { documents: [] };
  return documents?.map(({ content }) => content);
}

describe('documents of a data source', () => {
  beforeEach(() => {
    agentMock.reset();
    s3Mock.reset();
    agentMock.on(IngestKnowledgeBaseDocumentsCommand).resolves({
      documentDetails: [customDocument('faq', { status: 'STARTING' })],
    });
    agentMock.on(DeleteKnowledgeBaseDocumentsCommand).resolves({ documentDetails: [] });
    s3Mock.on(HeadObjectCommand).resolves({});
  });

  it('should create a custom data source without a location', async () => {
    // Arrange
    agentMock.on(CreateDataSourceCommand).resolves({
      dataSource: {
        ...KEY,
        name: 'faq',
        status: 'AVAILABLE',
        dataSourceConfiguration: { type: 'CUSTOM' },
        createdAt: UPDATED_AT,
        updatedAt: UPDATED_AT,
      },
    });

    // Act
    const response = await callRoute(routes, DATA_SOURCES_PATH, 'POST', {
      type: 'CUSTOM',
      name: 'faq',
      dataDeletionPolicy: 'DELETE',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body?.dataSource).toMatchObject({ type: 'CUSTOM', s3Uri: null });
    expect(agentMock.commandCalls(CreateDataSourceCommand)[0]?.args[0].input).toMatchObject({
      dataSourceConfiguration: { type: 'CUSTOM' },
      dataDeletionPolicy: 'DELETE',
    });
  });

  it('should list the documents of every page without the deleted ones', async () => {
    // Arrange
    agentMock
      .on(ListKnowledgeBaseDocumentsCommand)
      .resolvesOnce({
        documentDetails: [customDocument('gone', { status: 'NOT_FOUND' }), customDocument('faq')],
        nextToken: 'page-2',
      })
      .resolvesOnce({
        documentDetails: [
          {
            ...KEY,
            status: 'IGNORED',
            statusReason: 'The file is empty.',
            identifier: { dataSourceType: 'S3', s3: { uri: 's3://lc-docs/a.txt' } },
          },
        ],
      });

    // Act
    const response = await callRoute(routes, DOCUMENTS_PATH);

    // Assert
    expect(response.body).toEqual({
      documents: [
        {
          id: 'faq',
          status: 'INDEXED',
          statusReason: null,
          updatedAt: '2026-12-27T10:00:00.000Z',
        },
        {
          id: 's3://lc-docs/a.txt',
          status: 'IGNORED',
          statusReason: 'The file is empty.',
          updatedAt: null,
        },
      ],
    });
  });

  it('should add typed text, an uploaded file and a file in Amazon S3', async () => {
    // Act
    const response = await callRoute(routes, DOCUMENTS_PATH, 'POST', {
      documents: [
        { source: 'TEXT', id: 'faq', text: 'Cats sleep.' },
        {
          source: 'FILE',
          id: 'page',
          mimeType: 'text/html',
          contentBase64: Buffer.from('<p>Hi</p>').toString('base64'),
        },
        { source: 'S3', id: 'stored', s3Uri: 's3://lc-docs/docs/a.txt' },
        { source: 'S3', s3Uri: 's3://lc-docs/docs/a.txt' },
      ],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body?.documents).toMatchObject([{ id: 'faq', status: 'STARTING' }]);
    const s3Location = { uri: 's3://lc-docs/docs/a.txt' };
    expect(sentContents()).toEqual([
      {
        dataSourceType: 'CUSTOM',
        custom: {
          customDocumentIdentifier: { id: 'faq' },
          sourceType: 'IN_LINE',
          inlineContent: { type: 'TEXT', textContent: { data: 'Cats sleep.' } },
        },
      },
      {
        dataSourceType: 'CUSTOM',
        custom: {
          customDocumentIdentifier: { id: 'page' },
          sourceType: 'IN_LINE',
          inlineContent: {
            type: 'BYTE',
            byteContent: { mimeType: 'text/html', data: Buffer.from('<p>Hi</p>') },
          },
        },
      },
      {
        dataSourceType: 'CUSTOM',
        custom: {
          customDocumentIdentifier: { id: 'stored' },
          sourceType: 'S3_LOCATION',
          s3Location,
        },
      },
      { dataSourceType: 'S3', s3: { s3Location } },
    ]);
  });

  it('should add nothing when a file does not exist, and name it', async () => {
    // Arrange
    s3Mock
      .on(HeadObjectCommand, { Bucket: 'lc-docs', Key: 'docs/none.txt' })
      .rejects(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }));

    // Act
    const response = await callRoute(routes, DOCUMENTS_PATH, 'POST', {
      documents: [
        { source: 'S3', s3Uri: 's3://lc-docs/docs/a.txt' },
        { source: 'S3', s3Uri: 's3://lc-docs/docs/none.txt' },
      ],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body?.error).toEqual({
      code: 'NoSuchDocumentFile',
      message: 'There is no file at "s3://lc-docs/docs/none.txt".',
    });
    expect(agentMock.commandCalls(IngestKnowledgeBaseDocumentsCommand)).toHaveLength(0);
  });

  it.each([
    ['no document', []],
    ['more than 10 documents', Array(11).fill({ source: 'TEXT', id: 'faq', text: 'x' })],
    ['a text without an ID', [{ source: 'TEXT', text: 'x' }]],
    ['a bucket instead of a file', [{ source: 'S3', s3Uri: 's3://lc-docs/' }]],
  ])('should refuse %s', async (_what, documents) => {
    // Act
    const response = await callRoute(routes, DOCUMENTS_PATH, 'POST', { documents });

    // Assert
    expect(response.status).toBe(400);
    expect(agentMock.commandCalls(IngestKnowledgeBaseDocumentsCommand)).toHaveLength(0);
  });

  it('should delete the documents ten at a time', async () => {
    // Arrange
    const ids = Array.from({ length: 12 }, (_item, index) => `doc-${index}`);

    // Act
    const response = await callRoute(routes, `${DOCUMENTS_PATH}/delete`, 'POST', {
      dataSourceType: 'CUSTOM',
      ids,
    });

    // Assert
    expect(response.status).toBe(204);
    const sent = agentMock
      .commandCalls(DeleteKnowledgeBaseDocumentsCommand)
      .map(({ args }) => args[0].input.documentIdentifiers);
    expect(sent.map((batch) => batch?.length)).toEqual([10, 2]);
    expect(sent[1]?.[1]).toEqual({ dataSourceType: 'CUSTOM', custom: { id: 'doc-11' } });
  });

  it('should delete a file of an Amazon S3 data source by its URI', async () => {
    // Act
    await callRoute(routes, `${DOCUMENTS_PATH}/delete`, 'POST', {
      dataSourceType: 'S3',
      ids: ['s3://lc-docs/a.txt'],
    });

    // Assert
    expect(
      agentMock.commandCalls(DeleteKnowledgeBaseDocumentsCommand)[0]?.args[0].input,
    ).toMatchObject({
      documentIdentifiers: [{ dataSourceType: 'S3', s3: { uri: 's3://lc-docs/a.txt' } }],
    });
  });
});
