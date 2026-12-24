import {
  CreateIndexCommand,
  GetIndexCommand,
  GetVectorBucketCommand,
  GetVectorBucketLoggingCommand,
  GetVectorBucketPolicyCommand,
  GetVectorsCommand,
  ListTagsForResourceCommand,
  ListVectorsCommand,
  PutVectorBucketLoggingCommand,
  PutVectorsCommand,
  QueryVectorsCommand,
  S3VectorsClient,
  UpdateMetadataConfigurationCommand,
  type Index,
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
const INDEX_WITH_TITLE_FIELD: Index = {
  ...INDEX_ID,
  indexArn: `${BUCKET_ARN}/index/movies`,
  creationTime: new Date('2026-12-01T10:00:00Z'),
  dataType: 'float32',
  dimension: 2,
  distanceMetric: 'cosine',
  metadataConfiguration: {
    textSearchConfigurations: [{ metadataKey: 'title', language: 'en', status: 'ACTIVE' }],
  },
};

function routes() {
  return withApiErrors(createVectorBucketsRoutes(createTestAreaContext()));
}

describe('S3 vector bucket routes', () => {
  beforeEach(() => {
    vectorsMock.reset();
    vectorsMock.on(ListTagsForResourceCommand).resolves({ tags: {} });
    vectorsMock.on(GetVectorBucketLoggingCommand).resolves({ vectorBucketLoggingStatus: {} });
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
          logging: null,
        },
      },
    });
  });

  it('should describe the default index mode and the logging target', async () => {
    vectorsMock.on(GetVectorBucketCommand).resolves({
      vectorBucket: {
        vectorBucketName: 'demo',
        vectorBucketArn: BUCKET_ARN,
        creationTime: new Date('2026-12-01T10:00:00Z'),
        defaultIndexMode: 'ENHANCED',
      },
    });
    vectorsMock.on(GetVectorBucketPolicyCommand).rejects(awsError('NotFoundException', 404));
    vectorsMock.on(GetVectorBucketLoggingCommand).resolves({
      vectorBucketLoggingStatus: {
        loggingEnabled: {
          targetBucket: 'logs',
          targetPrefix: 'vectors/',
          targetObjectKeyFormat: { partitionedPrefix: { partitionDateSource: 'DeliveryTime' } },
        },
      },
    });

    const response = await callRoute(routes(), '/vector-buckets/demo');

    expect(response.body).toMatchObject({
      bucket: {
        defaultIndexMode: 'ENHANCED',
        logging: {
          targetBucket: 'logs',
          targetPrefix: 'vectors/',
          partitionDateSource: 'DeliveryTime',
        },
      },
    });
  });

  it('should turn logging on with a date partition and off with an empty status', async () => {
    vectorsMock.on(PutVectorBucketLoggingCommand).resolves({});
    const logging = { targetBucket: 'logs', targetPrefix: '', partitionDateSource: 'EventTime' };

    await callRoute(routes(), '/vector-buckets/demo/logging', 'PUT', { logging });
    await callRoute(routes(), '/vector-buckets/demo/logging', 'PUT', { logging: null });

    const calls = vectorsMock.commandCalls(PutVectorBucketLoggingCommand);
    expect(calls.map((call) => call.args[0].input.vectorBucketLoggingStatus)).toEqual([
      {
        loggingEnabled: {
          targetBucket: 'logs',
          targetPrefix: '',
          targetObjectKeyFormat: { partitionedPrefix: { partitionDateSource: 'EventTime' } },
        },
      },
      {},
    ]);
  });

  it('should create an index with full-text search fields', async () => {
    vectorsMock.on(CreateIndexCommand).resolves({});
    vectorsMock.on(GetIndexCommand).resolves({});

    await callRoute(routes(), '/vector-buckets/demo/indexes', 'POST', {
      name: 'movies',
      dimension: 3,
      distanceMetric: 'cosine',
      textSearchFields: [
        { metadataKey: 'plot', language: 'en' },
        { metadataKey: 'title', language: null },
      ],
    });

    expect(
      vectorsMock.commandCalls(CreateIndexCommand)[0]?.args[0].input.metadataConfiguration,
    ).toEqual({
      nonFilterableMetadataKeys: undefined,
      textSearchConfigurations: [
        { metadataKey: 'plot', language: 'en' },
        { metadataKey: 'title', language: undefined },
      ],
    });
  });

  it('should refuse two full-text search fields with one metadata key', async () => {
    const response = await callRoute(routes(), '/vector-buckets/demo/indexes', 'POST', {
      name: 'movies',
      dimension: 3,
      distanceMetric: 'cosine',
      textSearchFields: [
        { metadataKey: 'plot', language: 'en' },
        { metadataKey: 'plot', language: null },
      ],
    });

    expect(response.status).toBe(400);
  });

  it('should add and remove one full-text search field', async () => {
    vectorsMock.on(GetIndexCommand).resolves({ index: INDEX_WITH_TITLE_FIELD });
    vectorsMock.on(UpdateMetadataConfigurationCommand).resolves({});

    await callRoute(routes(), `${INDEX_PATH}/text-search-fields/plot`, 'PUT', { language: 'fr' });
    await callRoute(routes(), `${INDEX_PATH}/text-search-fields/plot`, 'DELETE');

    const inputs = vectorsMock
      .commandCalls(UpdateMetadataConfigurationCommand)
      .map((call) => call.args[0].input);
    expect(inputs).toEqual([
      { ...INDEX_ID, add: { textSearchConfigurations: [{ metadataKey: 'plot', language: 'fr' }] } },
      { ...INDEX_ID, delete: { textSearchConfigurations: [{ metadataKey: 'plot' }] } },
    ]);
  });

  it('should not replace a full-text search field that the page did not know', async () => {
    vectorsMock.on(GetIndexCommand).resolves({ index: INDEX_WITH_TITLE_FIELD });

    const { status, body } = await callRoute(
      routes(),
      `${INDEX_PATH}/text-search-fields/title`,
      'PUT',
      { language: null },
    );

    expect(status).toBe(409);
    expect(body).toMatchObject({
      error: {
        code: 'ConfigurationAlreadyExists',
        message: 'The vector index already has the full-text search field "title".',
      },
    });
    expect(vectorsMock.commandCalls(UpdateMetadataConfigurationCommand)).toHaveLength(0);
  });

  it('should send a text query without a vector', async () => {
    vectorsMock.on(QueryVectorsCommand).resolves({ vectors: [{ key: 'a' }] });

    const response = await callRoute(routes(), `${INDEX_PATH}/query`, 'POST', {
      text: { text: 'space', metadataKey: 'plot' },
      topK: 3,
    });

    expect(response.body).toEqual({ matches: [{ key: 'a', distance: null, metadata: null }] });
    expect(vectorsMock.commandCalls(QueryVectorsCommand)[0]?.args[0].input).toMatchObject({
      queryVector: undefined,
      queryTexts: [{ text: 'space', metadataKey: 'plot' }],
    });
  });

  it('should read every page of results up to top K', async () => {
    vectorsMock
      .on(QueryVectorsCommand)
      .resolvesOnce({ vectors: [{ key: 'a' }, { key: 'b' }], nextToken: 'page-2' })
      .resolvesOnce({ vectors: [{ key: 'c' }] });

    const response = await callRoute(routes(), `${INDEX_PATH}/query`, 'POST', {
      vector: [1, 0],
      topK: 3,
    });

    expect(response.body).toMatchObject({ matches: [{ key: 'a' }, { key: 'b' }, { key: 'c' }] });
    const tokens = vectorsMock
      .commandCalls(QueryVectorsCommand)
      .map((call) => call.args[0].input.nextToken);
    expect(tokens).toEqual([undefined, 'page-2']);
  });

  it('should refuse a query with neither a vector nor a text', async () => {
    const response = await callRoute(routes(), `${INDEX_PATH}/query`, 'POST', { topK: 3 });

    expect(response.status).toBe(400);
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
