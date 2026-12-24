import { expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from './area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  putLiveObject,
  removeLiveBucket,
} from './live-test-helpers.js';

type TagMap = Record<string, string>;

const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-sto-tags';
const LOADED: TagMap = { team: 'web', stage: 'test', old: 'yes' };

async function removeQuietly(path: string): Promise<void> {
  await callRoute(liveS3App, `/api/s3${path}`, 'DELETE');
}

/** Saves the tags from a page that was opened before someone else changed other tags. */
async function expectSafeTagSave(path: string, read: () => Promise<TagMap>): Promise<void> {
  await expectLive(204, `${path}/tags`, 'PUT', { tags: LOADED });
  const opened = await read();
  expect(opened).toMatchObject(LOADED);
  await expectLive(204, `${path}/tags`, 'PUT', { tags: { ...opened, team: 'api', cost: '1' } });

  const kept = Object.fromEntries(Object.entries(opened).filter(([key]) => key !== 'old'));
  await expectLive(204, `${path}/tags`, 'PUT', {
    tags: { ...kept, stage: 'live', new: '1' },
    loaded: opened,
  });

  expect(await read()).toEqual({ ...kept, team: 'api', cost: '1', stage: 'live', new: '1' });
}

describeLive('S3 tag saves from an outdated page against the emulator', () => {
  it('should keep the tags of others on a bucket and an access point', async () => {
    const bucket = await createLiveBucket('sto-tags');
    const accessPoint = uniqueName('lc-sto-ap');
    await expectLive(201, '/access-points', 'POST', {
      name: accessPoint,
      bucket,
      publicAccessBlock: {
        blockPublicAcls: true,
        ignorePublicAcls: true,
        blockPublicPolicy: true,
        restrictPublicBuckets: true,
      },
    });

    try {
      await expectSafeTagSave(`/buckets/${bucket}`, async () => {
        const { tags } = await expectLive<{ tags: { value: TagMap } }>(
          200,
          `/buckets/${bucket}/properties`,
        );
        return tags.value;
      });
      await expectSafeTagSave(`/access-points/${accessPoint}`, async () => {
        const { accessPoint: detail } = await expectLive<{ accessPoint: { tags: TagMap } }>(
          200,
          `/access-points/${accessPoint}`,
        );
        return detail.tags;
      });
    } finally {
      await removeQuietly(`/access-points/${accessPoint}`);
      await removeLiveBucket(bucket);
    }
  });

  it('should keep the tags of others on a table bucket and a vector bucket', async () => {
    const name = uniqueName('lc-sto-tags');
    const paths = [`/table-buckets/${name}`, `/vector-buckets/${name}`];
    await expectLive(201, '/table-buckets', 'POST', { name });
    await expectLive(201, '/vector-buckets', 'POST', { name });

    try {
      for (const path of paths) {
        await expectSafeTagSave(path, async () => {
          const { bucket } = await expectLive<{ bucket: { tags: TagMap } }>(200, path);
          return bucket.tags;
        });
      }
    } finally {
      for (const path of paths) await removeQuietly(path);
    }
  });

  it('should keep the tags of others on a file system', async () => {
    const bucketName = await createLiveBucket('sto-tags-fs', { versioning: true });
    const { fileSystem } = await expectLive<{ fileSystem: { id: string } }>(
      201,
      '/file-systems',
      'POST',
      { bucketName, roleArn: ROLE_ARN, subnetIds: [] },
    );
    const path = `/file-systems/${fileSystem.id}`;

    try {
      await expectSafeTagSave(path, async () => {
        const answer = await expectLive<{ fileSystem: { tags: TagMap } }>(200, path);
        return answer.fileSystem.tags;
      });
    } finally {
      await removeQuietly(path);
      await removeLiveBucket(bucketName);
    }
  });

  it('should keep the tags of others on a batch job and a Storage Lens dashboard', async () => {
    const bucket = await createLiveBucket('sto-tags-job');
    const name = uniqueName('lc-sto-tags');
    const { job } = await expectLive<{ job: { id: string } }>(201, '/batch-jobs', 'POST', {
      priority: 10,
      roleArn: ROLE_ARN,
      operation: { type: 'copy', bucket, prefix: 'copied' },
      manifest: { source: 'generated', bucket, prefix: 'logs/' },
    });
    await expectLive(201, '/storage-lens', 'POST', {
      name,
      settings: {
        isEnabled: true,
        scope: { mode: 'all', buckets: [] },
        metricCategories: [],
        prefixAggregation: null,
        storageLensGroups: null,
        isCloudWatchPublished: false,
        metricsExport: null,
        tableExport: null,
        expandedPrefixesExport: null,
      },
    });

    try {
      await expectSafeTagSave(`/batch-jobs/${job.id}`, async () => {
        const answer = await expectLive<{ job: { tags: TagMap } }>(200, `/batch-jobs/${job.id}`);
        return answer.job.tags;
      });
      await expectSafeTagSave(`/storage-lens/${name}`, async () => {
        const { dashboard } = await expectLive<{ dashboard: { tags: TagMap } }>(
          200,
          `/storage-lens/${name}`,
        );
        return dashboard.tags;
      });
    } finally {
      await callRoute(liveS3App, `/api/s3/batch-jobs/${job.id}/status`, 'PUT', {
        status: 'Cancelled',
      });
      await removeQuietly(`/storage-lens/${name}`);
      await removeLiveBucket(bucket);
    }
  });

  it('should keep the tags and the metadata of others on an object', async () => {
    const bucket = await createLiveBucket('sto-tags-obj');
    await putLiveObject(bucket, 'a.txt', 'text');
    const targets = { objects: [{ key: 'a.txt' }] };
    const run = (action: string, body: object) =>
      expectLive(200, `/buckets/${bucket}/object-actions/${action}`, 'POST', {
        targets,
        mode: 'replace',
        ...body,
      });
    const read = async () => {
      const { object } = await expectLive<{
        object: { tags: TagMap; metadata: TagMap; systemMetadata: TagMap };
      }>(200, `/buckets/${bucket}/object?key=a.txt`);
      return object;
    };
    const system = { 'Content-Type': 'text/plain', 'Cache-Control': 'no-cache' };

    try {
      await run('tags', { tags: LOADED });
      await run('metadata', { metadata: { system, user: { owner: 'me', old: 'yes' } } });
      const opened = await read();
      const loaded = { system: opened.systemMetadata, user: opened.metadata };
      await run('tags', { mode: 'add', tags: { team: 'api', cost: '1' } });
      await run('metadata', {
        mode: 'add',
        metadata: { system: { 'Content-Language': 'en' }, user: { owner: 'you', cost: '1' } },
      });

      await run('tags', { tags: { team: 'web', stage: 'live' }, loaded: opened.tags });
      await run('metadata', {
        metadata: {
          system: { ...system, 'Cache-Control': 'no-store' },
          user: { owner: 'me', new: '1' },
        },
        loaded,
      });

      expect(await read()).toMatchObject({
        tags: { team: 'api', cost: '1', stage: 'live' },
        metadata: { owner: 'you', cost: '1', new: '1' },
        systemMetadata: {
          'Content-Type': 'text/plain',
          'Cache-Control': 'no-store',
          'Content-Language': 'en',
        },
      });
      const saved = await read();
      expect([saved.tags, saved.metadata]).toEqual([
        { team: 'api', cost: '1', stage: 'live' },
        { owner: 'you', cost: '1', new: '1' },
      ]);
    } finally {
      await removeLiveBucket(bucket);
    }
  });
});
