import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import type { ObjectDetails } from '../objects/object-details.js';
import type { ObjectListing } from '../objects/object-listing.js';
import { putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';
import type { ActionResult } from './action-targets.js';

const OWNER_GRANT = { grantee: 'owner', permissions: ['READ', 'READ_ACP', 'WRITE_ACP'] };
const ALL_SUCCEEDED = { succeededCount: 1, failed: [] };

describeLive('S3 object actions on the emulator', () => {
  const bucket = uniqueName('lc-s3b-action');
  const otherBucket = uniqueName('lc-s3b-target');

  async function run(action: string, body: unknown) {
    return sendS3<ActionResult>(`/buckets/${bucket}/object-actions/${action}`, 'POST', body);
  }

  async function getObject(key: string, inBucket = bucket): Promise<ObjectDetails> {
    const { body } = await sendS3<{ object: ObjectDetails }>(
      `/buckets/${inBucket}/object?${new URLSearchParams({ key })}`,
    );
    return body.object;
  }

  async function listKeys(prefix: string, inBucket = bucket): Promise<string[]> {
    const search = new URLSearchParams({ prefix });
    const { body } = await sendS3<ObjectListing>(`/buckets/${inBucket}/objects?${search}`);
    return body.objects.map((object) => object.key);
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket });
    await sendS3('/buckets', 'POST', { name: otherBucket });
    await sendS3(`/buckets/${bucket}/ownership`, 'PUT', { ownership: 'ObjectWriter' });
    await sendS3(`/buckets/${bucket}/public-access-block`, 'PUT', {
      blockPublicAcls: false,
      ignorePublicAcls: false,
      blockPublicPolicy: true,
      restrictPublicBuckets: true,
    });
  });

  afterAll(async () => {
    await removeBuckets([bucket, otherBucket]);
  });

  it('should keep the other settings on every edit', async () => {
    const key = 'edit/ü file.txt';
    const targets = { objects: [{ key }] };
    await putTextObject(bucket, key, 'text');

    const results = [
      await run('make-public', { targets }),
      await run('tags', { targets, mode: 'add', tags: { team: 'web' } }),
      await run('metadata', {
        targets,
        mode: 'add',
        metadata: {
          system: { 'Cache-Control': 'no-cache', 'x-amz-website-redirect-location': '/new' },
          user: { owner: 'me' },
        },
      }),
      await run('encryption', {
        targets,
        encryption: { type: 'aws:kms', kmsKeyId: 'alias/aws/s3', bucketKeyEnabled: true },
      }),
      await run('storage-class', { targets, storageClass: 'STANDARD_IA' }),
      await run('metadata', { targets, mode: 'add', metadata: { user: { stage: 'test' } } }),
    ];

    expect(results.map((result) => result.body)).toEqual(results.map(() => ALL_SUCCEEDED));
    expect(await getObject(key)).toMatchObject({
      storageClass: 'STANDARD_IA',
      encryption: { type: 'aws:kms', bucketKeyEnabled: true },
      tags: { team: 'web' },
      metadata: { owner: 'me', stage: 'test' },
      systemMetadata: {
        'Content-Type': 'text/plain',
        'Cache-Control': 'no-cache',
        'x-amz-website-redirect-location': '/new',
      },
    });
    const { body } = await sendS3(`/buckets/${bucket}/object/acl?${new URLSearchParams({ key })}`);
    expect(body).toMatchObject({
      acl: { grants: [OWNER_GRANT, { grantee: 'everyone', permissions: ['READ'] }] },
    });
  });

  it('should copy a folder to another bucket, with or without the settings', async () => {
    await putTextObject(bucket, 'docs/a.txt', 'a');
    await putTextObject(bucket, 'docs/img/b.txt', 'b');
    await run('storage-class', {
      targets: { prefixes: ['docs/'] },
      storageClass: 'INTELLIGENT_TIERING',
    });
    const copy = {
      targets: { prefixes: ['docs/'] },
      destinationBucket: otherBucket,
    };

    const withSettings = await run('copy', {
      ...copy,
      destinationPrefix: 'full/',
      copiesSettings: true,
    });
    const plain = await run('copy', { ...copy, destinationPrefix: 'bare/', copiesSettings: false });

    expect([withSettings.body, plain.body]).toEqual([
      { succeededCount: 2, failed: [] },
      { succeededCount: 2, failed: [] },
    ]);
    const full = await getObject('full/docs/img/b.txt', otherBucket);
    const bare = await getObject('bare/docs/img/b.txt', otherBucket);
    expect(full.storageClass).toBe('INTELLIGENT_TIERING');
    expect(bare.storageClass).toBeNull();
  });

  it('should move and rename objects and refuse a taken name', async () => {
    await putTextObject(bucket, 'move/a.txt', 'a');
    await putTextObject(bucket, 'move/b.txt', 'b');

    const moved = await run('move', {
      targets: { objects: [{ key: 'move/a.txt' }] },
      basePrefix: 'move/',
      destinationBucket: bucket,
      destinationPrefix: 'moved/',
      copiesSettings: true,
    });
    const renamed = await run('rename', { key: 'moved/a.txt', newName: 'c.txt' });
    const taken = await run('rename', { key: 'moved/c.txt', newName: 'c.txt' });

    expect(moved.body).toEqual(ALL_SUCCEEDED);
    expect(renamed.status).toBe(200);
    expect(taken.status).toBe(409);
    expect(await listKeys('move/')).toEqual(['move/b.txt']);
    expect(await listKeys('moved/')).toEqual(['moved/c.txt']);
  });

  it('should restore an archived object before it can be copied', async () => {
    const targets = { objects: [{ key: 'ice.txt' }] };
    await putTextObject(bucket, 'ice.txt', 'ice');
    await run('storage-class', { targets, storageClass: 'GLACIER' });

    const archived = await run('storage-class', { targets, storageClass: 'STANDARD' });
    const restore = await run('restore', { targets, days: 1, tier: 'Expedited' });

    expect(archived.body.failed[0]?.message).toMatch(/storage class/);
    expect(restore.body).toEqual(ALL_SUCCEEDED);
    expect((await getObject('ice.txt')).restore).not.toBeNull();
    const listing = await sendS3<ObjectListing>(`/buckets/${bucket}/objects?prefix=ice`);
    expect(listing.body.objects[0]?.restore).not.toBeNull();
  });
});
