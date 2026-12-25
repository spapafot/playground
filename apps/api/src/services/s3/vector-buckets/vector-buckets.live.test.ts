import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  removeLiveBucket,
  waitFor,
} from '../shared/live-test-helpers.js';
import type { VectorBucketDetail } from './vector-buckets-service.js';
import type { VectorIndexDetail, VectorIndexSummary } from './vector-indexes-service.js';
import type { VectorMatch, VectorPage } from './vectors-service.js';

const bucketNames: string[] = [];

async function createVectorBucket(input: object = {}): Promise<VectorBucketDetail> {
  const { bucket } = await expectLive<{ bucket: VectorBucketDetail }>(
    201,
    '/vector-buckets',
    'POST',
    { name: uniqueName('lc-s3a-vectors'), ...input },
  );
  bucketNames.push(bucket.name);
  return bucket;
}

async function createIndexWithVectors(): Promise<string> {
  const { name } = await createVectorBucket();
  const path = `/vector-buckets/${name}/indexes/movies`;
  await expectLive(201, `/vector-buckets/${name}/indexes`, 'POST', {
    name: 'movies',
    dimension: 2,
    distanceMetric: 'euclidean',
    nonFilterableMetadataKeys: ['plot'],
  });
  for (const [key, data, genre] of [
    ['near', [1, 1], 'drama'],
    ['far', [9, 9], 'drama'],
    ['other', [1, 2], 'comedy'],
  ] as const) {
    await expectLive(204, `${path}/vector`, 'PUT', { key, data, metadata: { genre, plot: 'x' } });
  }
  return path;
}

describeLive('S3 vector buckets against the emulator', () => {
  afterAll(async () => {
    for (const name of bucketNames) {
      const path = `/api/s3/vector-buckets/${name}`;
      const { status, body } = await callRoute(liveS3App, `${path}/indexes`);
      if (status !== 200) continue;
      for (const index of (body as { indexes: VectorIndexSummary[] }).indexes) {
        await callRoute(liveS3App, `${path}/indexes/${index.name}`, 'DELETE');
      }
      await callRoute(liveS3App, path, 'DELETE');
    }
  });

  it('should create, list, change and delete a vector bucket', async () => {
    const { name, arn } = await createVectorBucket({ tags: { old: '1' } });
    const path = `/vector-buckets/${name}`;
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3vectors:ListIndexes',
          Resource: arn,
        },
      ],
    });

    await expectLive(204, `${path}/policy`, 'PUT', { policy });
    await expectLive(204, `${path}/tags`, 'PUT', { tags: { team: 's3' } });
    const { buckets } = await expectLive<{ buckets: { name: string }[] }>(200, '/vector-buckets');
    const { bucket } = await expectLive<{ bucket: VectorBucketDetail }>(200, path);
    await expectLive(204, `${path}/policy`, 'DELETE');
    await expectLive(204, path, 'DELETE');

    expect(buckets.map((item) => item.name)).toContain(name);
    expect(bucket).toMatchObject({ tags: { team: 's3' }, encryption: { type: 'AES256' } });
    expect(bucket.policy).toContain('s3vectors:ListIndexes');
    await expectLive(404, path);
  });

  it('should find the nearest vectors that match a filter', async () => {
    const path = await createIndexWithVectors();

    const { matches } = await expectLive<{ matches: VectorMatch[] }>(200, `${path}/query`, 'POST', {
      vectorKey: 'near',
      topK: 2,
      filter: { genre: 'drama' },
    });

    expect(matches.map((match) => match.key)).toEqual(['near', 'far']);
    expect(matches[0]?.distance).toBe(0);
  });

  it('should return more than one page of results for a top K over 100', async () => {
    const vectorCount = 105;
    const path = await createIndexWithVectors();
    for (let index = 0; index < vectorCount; index += 1) {
      await expectLive(204, `${path}/vector`, 'PUT', { key: `v${index}`, data: [index, 3] });
    }

    const { matches } = await expectLive<{ matches: VectorMatch[] }>(200, `${path}/query`, 'POST', {
      vector: [0, 0],
      topK: vectorCount,
    });

    expect(matches).toHaveLength(vectorCount);
  });

  it('should page, replace and delete vectors', async () => {
    const path = await createIndexWithVectors();

    const first = await expectLive<VectorPage>(200, `${path}/vectors?maxResults=2`);
    const token = encodeURIComponent(first.nextToken ?? '');
    const second = await expectLive<VectorPage>(200, `${path}/vectors?nextToken=${token}`);
    await expectLive(204, `${path}/vector`, 'PUT', { key: 'near', data: [5, 5] });
    const { vector } = await expectLive<{ vector: object }>(200, `${path}/vector?key=near`);
    await expectLive(204, `${path}/vectors`, 'DELETE', { keys: ['near'] });

    expect([...first.vectors, ...second.vectors].map(({ key }) => key).sort()).toEqual([
      'far',
      'near',
      'other',
    ]);
    // A vector put without metadata comes back with an empty object
    expect(vector).toEqual({ key: 'near', data: [5, 5], metadata: {} });
    await expectLive(404, `${path}/vector?key=near`);
  });

  it('should show the default index mode and turn server access logging on and off', async () => {
    const { name, defaultIndexMode } = await createVectorBucket();
    const logBucket = await createLiveBucket('vector-logs');
    const path = `/vector-buckets/${name}`;
    const logging = {
      targetBucket: logBucket,
      targetPrefix: 'vectors/',
      partitionDateSource: 'DeliveryTime',
    };

    try {
      await expectLive(204, `${path}/logging`, 'PUT', { logging });
      const on = await expectLive<{ bucket: VectorBucketDetail }>(200, path);
      await expectLive(204, `${path}/logging`, 'PUT', { logging: null });
      const off = await expectLive<{ bucket: VectorBucketDetail }>(200, path);

      expect(defaultIndexMode).toBe('ENHANCED');
      expect(on.bucket.logging).toEqual(logging);
      expect(off.bucket.logging).toBeNull();
    } finally {
      await removeLiveBucket(logBucket);
    }
  });

  it('should search the text of a full-text search field, alone and with a vector', async () => {
    const { name } = await createVectorBucket();
    const path = `/vector-buckets/${name}/indexes/notes`;
    await expectLive(201, `/vector-buckets/${name}/indexes`, 'POST', {
      name: 'notes',
      dimension: 2,
      distanceMetric: 'cosine',
      nonFilterableMetadataKeys: ['body'],
      textSearchFields: [{ metadataKey: 'body', language: 'en' }],
    });
    for (const [key, data, body] of [
      ['fox', [1, 0], 'the quick brown fox'],
      ['dog', [0, 1], 'a lazy dog sleeps'],
    ] as const) {
      await expectLive(204, `${path}/vector`, 'PUT', { key, data, metadata: { body } });
    }
    // The field is BUILDING for a moment, and text queries are refused until it is ACTIVE
    const { index } = await waitFor(
      () => expectLive<{ index: VectorIndexDetail }>(200, path),
      (body) => body.index.textSearchFields[0]?.status === 'ACTIVE',
    );
    const text = { text: 'fox', metadataKey: 'body' };

    const textOnly = await expectLive<{ matches: VectorMatch[] }>(200, `${path}/query`, 'POST', {
      text,
      topK: 2,
    });
    const hybrid = await expectLive<{ matches: VectorMatch[] }>(200, `${path}/query`, 'POST', {
      text,
      vector: [0, 1],
      topK: 2,
    });

    expect(index).toMatchObject({
      indexMode: 'ENHANCED',
      textSearchFields: [{ metadataKey: 'body', language: 'en', status: 'ACTIVE' }],
    });
    expect(textOnly.matches.map((match) => match.key)).toEqual(['fox']);
    expect(hybrid.matches.map((match) => match.key).sort()).toEqual(['dog', 'fox']);
  });

  it('should add and remove a full-text search field of an index', async () => {
    const path = await createIndexWithVectors();

    await expectLive(204, `${path}/text-search-fields/genre`, 'PUT', { language: null });
    await expectLive(409, `${path}/text-search-fields/genre`, 'PUT', { language: 'en' });
    const added = await expectLive<{ index: VectorIndexDetail }>(200, path);
    await expectLive(204, `${path}/text-search-fields/genre`, 'DELETE');
    const removed = await expectLive<{ index: VectorIndexDetail }>(200, path);

    expect(added.index.textSearchFields).toEqual([
      { metadataKey: 'genre', language: null, status: expect.any(String) },
    ]);
    expect(removed.index.textSearchFields).toEqual([]);
  });

  it('should describe an index and refuse to delete the bucket that has it', async () => {
    const path = await createIndexWithVectors();
    const bucketPath = path.replace('/indexes/movies', '');

    await expectLive(204, `${path}/tags`, 'PUT', { tags: { team: 's3' } });
    const { index } = await expectLive<{ index: VectorIndexDetail }>(200, path);
    await expectLive(409, bucketPath, 'DELETE');
    await expectLive(204, path, 'DELETE');

    expect(index).toMatchObject({
      dataType: 'float32',
      dimension: 2,
      distanceMetric: 'euclidean',
      nonFilterableMetadataKeys: ['plot'],
      tags: { team: 's3' },
    });
    await expectLive(404, path);
  });
});
