import {
  CreateIndexCommand,
  GetIndexCommand,
  GetVectorBucketCommand,
  GetVectorBucketPolicyCommand,
  GetVectorsCommand,
  ListTagsForResourceCommand,
  ListVectorsCommand,
  PutVectorsCommand,
  QueryVectorsCommand,
  S3VectorsClient,
} from '@aws-sdk/client-s3vectors';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createVectorBucketsRoutes } from './routes.js';

const vectorsMock = mockClient(S3VectorsClient);
const BUCKET_ARN = 'arn:aws:s3vectors:us-east-1:000000000000:bucket/demo';
const INDEX_PATH = '/vector-buckets/demo/indexes/movies';
const INDEX_ID = { vectorBucketName: 'demo', indexName: 'movies' };

function routes() {
  return withApiErrors(createVectorBucketsRoutes(createTestAreaContext()));
}

describe('S3 vector bucket routes', () => {
  beforeEach(() => {
    vectorsMock.reset();
    vectorsMock.on(ListTagsForResourceCommand).resolves({ tags: {} });
  });

  it('should describe a bucket that has no policy', async () => {
    vectorsMock.on(GetVectorBucketCommand).resolves({
      vectorBucket: {
        vectorBucketName: 'demo',
        vectorBucketArn: BUCKET_ARN,
        creationTime: new Date('2026-12-01T10:00:00Z'),
        encryptionConfiguration: { sseType: 'aws:kms', kmsKeyArn: 'arn:key' },
      },
    });
    vectorsMock.on(GetVectorBucketPolicyCommand).rejects(awsError('NotFoundException', 404));

    const response = await callRoute(routes(), '/vector-buckets/demo');

    expect(response).toMatchObject({
      status: 200,
      body: {
        bucket: {
          arn: BUCKET_ARN,
          encryption: { type: 'aws:kms', kmsKeyId: 'arn:key' },
          policy: null,
        },
      },
    });
  });

  it('should create an index and leave out an empty metadata configuration', async () => {
    vectorsMock.on(CreateIndexCommand).resolves({});
    vectorsMock.on(GetIndexCommand).resolves({});

    const response = await callRoute(routes(), '/vector-buckets/demo/indexes', 'POST', {
      name: 'movies',
      dimension: 3,
      distanceMetric: 'cosine',
      nonFilterableMetadataKeys: [],
    });

    expect(response.status).toBe(201);
    expect(vectorsMock.commandCalls(CreateIndexCommand)[0]?.args[0].input).toEqual({
      ...INDEX_ID,
      dataType: 'float32',
      dimension: 3,
      distanceMetric: 'cosine',
      metadataConfiguration: undefined,
      encryptionConfiguration: undefined,
      tags: undefined,
    });
  });

  it('should list vectors page by page without their numbers', async () => {
    vectorsMock
      .on(ListVectorsCommand)
      .resolves({ vectors: [{ key: 'a', metadata: { genre: 'x' } }], nextToken: 'next' });

    const response = await callRoute(routes(), `${INDEX_PATH}/vectors?nextToken=first`);

    expect(response.body).toEqual({
      vectors: [{ key: 'a', metadata: { genre: 'x' } }],
      nextToken: 'next',
    });
    expect(vectorsMock.commandCalls(ListVectorsCommand)[0]?.args[0].input).toEqual({
      ...INDEX_ID,
      maxResults: 100,
      nextToken: 'first',
      returnMetadata: true,
    });
  });

  it('should answer 404 for a vector that does not exist', async () => {
    vectorsMock.on(GetVectorsCommand).resolves({ vectors: [] });

    expect((await callRoute(routes(), `${INDEX_PATH}/vector?key=nope`)).status).toBe(404);
  });

  it('should put a vector with its metadata', async () => {
    vectorsMock.on(PutVectorsCommand).resolves({});

    const response = await callRoute(routes(), `${INDEX_PATH}/vector`, 'PUT', {
      key: 'a',
      data: [1, 0.5, 0],
      metadata: { genre: 'x' },
    });

    expect(response.status).toBe(204);
    expect(vectorsMock.commandCalls(PutVectorsCommand)[0]?.args[0].input).toEqual({
      ...INDEX_ID,
      vectors: [{ key: 'a', data: { float32: [1, 0.5, 0] }, metadata: { genre: 'x' } }],
    });
  });

  it('should query with the numbers of a stored vector', async () => {
    vectorsMock
      .on(GetVectorsCommand)
      .resolves({ vectors: [{ key: 'a', data: { float32: [1, 2] } }] });
    vectorsMock
      .on(QueryVectorsCommand)
      .resolves({ vectors: [{ key: 'b', distance: 0.1 }], distanceMetric: 'cosine' });

    const response = await callRoute(routes(), `${INDEX_PATH}/query`, 'POST', {
      vectorKey: 'a',
      topK: 5,
      filter: { genre: 'x' },
    });

    expect(response).toEqual({
      status: 200,
      body: { matches: [{ key: 'b', distance: 0.1, metadata: null }] },
    });
    expect(vectorsMock.commandCalls(QueryVectorsCommand)[0]?.args[0].input).toMatchObject({
      queryVector: { float32: [1, 2] },
      filter: { genre: 'x' },
      topK: 5,
    });
  });

  it('should refuse a query without a vector', async () => {
    expect((await callRoute(routes(), `${INDEX_PATH}/query`, 'POST', { topK: 5 })).status).toBe(
      400,
    );
  });
});
