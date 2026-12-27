import {
  BedrockAgentClient,
  CreateDataSourceCommand,
  CreateKnowledgeBaseCommand,
  GetKnowledgeBaseCommand,
  type KnowledgeBase,
  type StorageConfiguration,
  ValidationException,
} from '@aws-sdk/client-bedrock-agent';
import {
  CreateIndexCommand,
  CreateVectorBucketCommand,
  DeleteIndexCommand,
  DeleteVectorBucketCommand,
  GetIndexCommand,
  S3VectorsClient,
} from '@aws-sdk/client-s3vectors';
import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createKnowledgeBasesRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const vectorsMock = mockClient(S3VectorsClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createKnowledgeBasesRoutes(createTestBedrockContext()));

const KB_ID = 'KB12345678';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-role';
const MODEL_ARN = 'arn:aws:bedrock:us-east-1::foundation-model/amazon.titan-embed-text-v2:0';
const BUCKET_ARN = 'arn:aws:s3vectors:us-east-1:000000000000:bucket/lc-vectors';
const INDEX_ARN = `${BUCKET_ARN}/index/lc-index`;
const COLLECTION_ARN = 'arn:aws:aoss:us-east-1:000000000000:collection/abc123';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const QUICK_CREATE = { method: 'QUICK_CREATE', dimension: 512, kmsKeyArn: KEY_ARN };

const VECTOR_KNOWLEDGE_BASE: KnowledgeBase = {
  knowledgeBaseId: KB_ID,
  name: 'lc-kb',
  knowledgeBaseArn: `arn:aws:bedrock:us-east-1:000000000000:knowledge-base/${KB_ID}`,
  roleArn: ROLE_ARN,
  status: 'CREATING',
  createdAt: new Date('2026-11-20T10:00:00.000Z'),
  updatedAt: new Date('2026-11-20T10:00:00.000Z'),
  knowledgeBaseConfiguration: {
    type: 'VECTOR',
    vectorKnowledgeBaseConfiguration: {
      embeddingModelArn: MODEL_ARN,
      embeddingModelConfiguration: {
        bedrockEmbeddingModelConfiguration: { dimensions: 512, embeddingDataType: 'FLOAT32' },
      },
    },
  },
  storageConfiguration: { type: 'S3_VECTORS', s3VectorsConfiguration: { indexArn: INDEX_ARN } },
};

function create(body: Record<string, unknown>) {
  return callRoute(routes, '/knowledge-bases', 'POST', {
    type: 'VECTOR',
    name: 'lc-kb',
    roleArn: ROLE_ARN,
    embeddingModelArn: MODEL_ARN,
    ...body,
  });
}

function refusal(message: string): ValidationException {
  return new ValidationException({ message, $metadata: { httpStatusCode: 400 } });
}

function newBucketName(): string {
  return vectorsMock.commandCalls(CreateVectorBucketCommand)[0]?.args[0].input
    .vectorBucketName as string;
}

describe('knowledge bases with a vector store', () => {
  beforeEach(() => {
    agentMock.reset();
    vectorsMock.reset();
    s3Mock.reset();
    s3Mock.on(HeadBucketCommand).resolves({});
    vectorsMock.onAnyCommand().resolves({});
    vectorsMock.on(GetIndexCommand).resolves({ index: { indexArn: INDEX_ARN } as never });
  });

  it('should create a vector bucket with an index and name it in the knowledge base', async () => {
    // Arrange
    agentMock.on(CreateKnowledgeBaseCommand).resolves({ knowledgeBase: VECTOR_KNOWLEDGE_BASE });

    // Act
    const response = await create({ embeddingDimensions: 512, vectorStore: QUICK_CREATE });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body?.knowledgeBase).toMatchObject({
      type: 'VECTOR',
      embeddingModelArn: MODEL_ARN,
      embeddingDimensions: 512,
      vectorStore: { type: 'S3_VECTORS', vectorBucketName: 'lc-vectors', indexName: 'lc-index' },
    });
    expect(newBucketName()).toMatch(/^bedrock-knowledge-base-[0-9a-f]{8}$/);
    expect(
      vectorsMock.commandCalls(CreateVectorBucketCommand)[0]?.args[0].input.encryptionConfiguration,
    ).toEqual({ sseType: 'aws:kms', kmsKeyArn: KEY_ARN });
    expect(vectorsMock.commandCalls(CreateIndexCommand)[0]?.args[0].input).toMatchObject({
      vectorBucketName: newBucketName(),
      dimension: 512,
      distanceMetric: 'cosine',
    });
    expect(agentMock.commandCalls(CreateKnowledgeBaseCommand)[0]?.args[0].input).toMatchObject({
      knowledgeBaseConfiguration: VECTOR_KNOWLEDGE_BASE.knowledgeBaseConfiguration,
      storageConfiguration: VECTOR_KNOWLEDGE_BASE.storageConfiguration,
    });
  });

  it('should use an existing index and leave out dimensions that the model does not take', async () => {
    // Arrange
    agentMock.on(CreateKnowledgeBaseCommand).resolves({ knowledgeBase: VECTOR_KNOWLEDGE_BASE });

    // Act
    await create({ vectorStore: { method: 'EXISTING', indexArn: INDEX_ARN } });

    // Assert
    expect(vectorsMock.calls()).toHaveLength(0);
    expect(
      agentMock.commandCalls(CreateKnowledgeBaseCommand)[0]?.args[0].input
        .knowledgeBaseConfiguration?.vectorKnowledgeBaseConfiguration,
    ).toEqual({ embeddingModelArn: MODEL_ARN, embeddingModelConfiguration: undefined });
  });

  it('should remove the new index and its bucket when the knowledge base is refused', async () => {
    // Arrange
    agentMock.on(CreateKnowledgeBaseCommand).rejects(refusal('The name is taken.'));

    // Act
    const response = await create({ vectorStore: QUICK_CREATE });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { message: 'The name is taken.' } });
    const calls = vectorsMock.calls().map(({ args }) => args[0].constructor.name);
    expect(calls.slice(-2)).toEqual(['DeleteIndexCommand', 'DeleteVectorBucketCommand']);
    expect(vectorsMock.commandCalls(DeleteIndexCommand)[0]?.args[0].input.vectorBucketName).toBe(
      newBucketName(),
    );
  });

  it('should name what stays when the new vector store cannot be removed', async () => {
    // Arrange
    agentMock.on(CreateKnowledgeBaseCommand).rejects(refusal('The name is taken.'));
    vectorsMock.on(DeleteVectorBucketCommand).rejects(refusal('Not now.'));

    // Act
    const response = await create({ vectorStore: QUICK_CREATE });

    // Assert
    expect(response.body).toMatchObject({
      error: {
        message: `The name is taken. The new vector bucket ${newBucketName()} is still there. Delete what is left in the S3 console.`,
      },
    });
  });

  it('should connect to the index of an OpenSearch Serverless collection', async () => {
    // Arrange
    const fieldMapping = {
      vectorField: 'embeddings',
      textField: 'text',
      metadataField: 'bedrock-metadata',
    };
    const storageConfiguration: StorageConfiguration = {
      type: 'OPENSEARCH_SERVERLESS',
      opensearchServerlessConfiguration: {
        collectionArn: COLLECTION_ARN,
        vectorIndexName: 'lc-index',
        fieldMapping,
      },
    };
    agentMock
      .on(CreateKnowledgeBaseCommand)
      .resolves({ knowledgeBase: { ...VECTOR_KNOWLEDGE_BASE, storageConfiguration } });

    // Act
    const response = await create({
      vectorStore: {
        method: 'OPENSEARCH_SERVERLESS',
        collectionArn: COLLECTION_ARN,
        indexName: 'lc-index',
        ...fieldMapping,
      },
    });

    // Assert
    expect(vectorsMock.calls()).toHaveLength(0);
    expect(agentMock.commandCalls(CreateKnowledgeBaseCommand)[0]?.args[0].input).toMatchObject({
      storageConfiguration,
    });
    expect(response.body?.knowledgeBase).toMatchObject({
      vectorStore: {
        type: 'OPENSEARCH_SERVERLESS',
        vectorBucketName: null,
        indexName: 'lc-index',
        collectionArn: COLLECTION_ARN,
        fieldMapping,
      },
    });
  });

  it('should refuse the ARN of a collection that ends with its name', async () => {
    // Act
    const response = await create({
      vectorStore: {
        method: 'OPENSEARCH_SERVERLESS',
        collectionArn: 'arn:aws:aoss:us-east-1:000000000000:collection/lc-collection',
        indexName: 'lc-index',
        vectorField: 'embeddings',
        textField: 'text',
        metadataField: 'metadata',
      },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(agentMock.calls()).toHaveLength(0);
  });

  it('should refuse an index that is not named by its ARN', async () => {
    const response = await create({ vectorStore: { method: 'EXISTING', indexArn: BUCKET_ARN } });

    expect(response.status).toBe(400);
    expect(agentMock.calls()).toHaveLength(0);
  });

  it('should read a store that names the index by its bucket, and one of another type', async () => {
    // Arrange
    agentMock
      .on(GetKnowledgeBaseCommand)
      .resolvesOnce({
        knowledgeBase: {
          ...VECTOR_KNOWLEDGE_BASE,
          storageConfiguration: {
            type: 'S3_VECTORS',
            s3VectorsConfiguration: { vectorBucketArn: BUCKET_ARN, indexName: 'lc-index' },
          },
        },
      })
      .resolves({
        knowledgeBase: { ...VECTOR_KNOWLEDGE_BASE, storageConfiguration: { type: 'PINECONE' } },
      });

    // Act
    const byBucket = await callRoute(routes, `/knowledge-bases/${KB_ID}`);
    const pinecone = await callRoute(routes, `/knowledge-bases/${KB_ID}`);

    // Assert
    expect(byBucket.body?.knowledgeBase).toMatchObject({
      vectorStore: { vectorBucketName: 'lc-vectors', indexName: 'lc-index' },
    });
    expect(pinecone.body?.knowledgeBase).toMatchObject({
      vectorStore: { type: 'PINECONE', vectorBucketName: null, indexName: null },
    });
  });

  it('should add an S3 data source with its chunking, parser and key', async () => {
    // Arrange
    agentMock.on(GetKnowledgeBaseCommand).resolves({ knowledgeBase: VECTOR_KNOWLEDGE_BASE });
    agentMock.on(CreateDataSourceCommand).resolves({ dataSource: { name: 'docs' } as never });

    // Act
    const response = await callRoute(routes, `/knowledge-bases/${KB_ID}/data-sources`, 'POST', {
      type: 'S3',
      name: 'docs',
      s3Uri: 's3://lc-docs/docs/',
      dataDeletionPolicy: 'RETAIN',
      chunking: { strategy: 'FIXED_SIZE', maxTokens: 300, overlapPercentage: 20 },
      parsing: { strategy: 'BEDROCK_DATA_AUTOMATION' },
      kmsKeyArn: KEY_ARN,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(agentMock.commandCalls(CreateDataSourceCommand)[0]?.args[0].input).toEqual({
      knowledgeBaseId: KB_ID,
      name: 'docs',
      description: undefined,
      dataDeletionPolicy: 'RETAIN',
      dataSourceConfiguration: {
        type: 'S3',
        s3Configuration: { bucketArn: 'arn:aws:s3:::lc-docs', inclusionPrefixes: ['docs/'] },
      },
      vectorIngestionConfiguration: {
        chunkingConfiguration: {
          chunkingStrategy: 'FIXED_SIZE',
          fixedSizeChunkingConfiguration: { maxTokens: 300, overlapPercentage: 20 },
        },
        parsingConfiguration: { parsingStrategy: 'BEDROCK_DATA_AUTOMATION' },
      },
      serverSideEncryptionConfiguration: { kmsKeyArn: KEY_ARN },
    });
  });
});
