import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  putLiveObject,
  removeLiveBucket,
} from '../shared/live-test-helpers.js';
import type { DirectoryBucketDetail } from './directory-buckets-service.js';

const ZONE_ID = 'use1-az4';
const names: string[] = [];
const generalPurposeNames: string[] = [];

async function createDirectoryBucket(input: object = {}): Promise<DirectoryBucketDetail> {
  const { bucket } = await expectLive<{ bucket: DirectoryBucketDetail }>(
    201,
    '/directory-buckets',
    'POST',
    { baseName: uniqueName('lc-s3a-dir'), availabilityZoneId: ZONE_ID, ...input },
  );
  names.push(bucket.name);
  return bucket;
}

async function getDirectoryBucket(name: string): Promise<DirectoryBucketDetail> {
  const path = `/directory-buckets/${name}`;
  return (await expectLive<{ bucket: DirectoryBucketDetail }>(200, path)).bucket;
}

describeLive('S3 directory buckets against the emulator', () => {
  afterAll(async () => {
    for (const name of names) {
      await callRoute(liveS3App, `/api/s3/directory-buckets/${name}/empty`, 'POST');
      await callRoute(liveS3App, `/api/s3/directory-buckets/${name}`, 'DELETE');
    }
    for (const name of generalPurposeNames) await removeLiveBucket(name);
  });

  it('should list a directory bucket on its own list only', async () => {
    const { name } = await createDirectoryBucket({ tags: { team: 's3' } });

    const directory = await expectLive<{ buckets: { name: string }[] }>(200, '/directory-buckets');
    const general = await expectLive<{ buckets: { name: string }[] }>(200, '/buckets');

    expect(directory.buckets.map((bucket) => bucket.name)).toContain(name);
    expect(general.buckets.map((bucket) => bucket.name)).not.toContain(name);
    expect((await getDirectoryBucket(name)).tags).toEqual({ team: 's3' });
    // The object pages of general purpose buckets look the bucket up here
    expect(await expectLive(200, `/buckets/${name}`)).toMatchObject({ bucket: { name } });
  });

  it('should keep object keys as they are and refuse to delete a bucket that has objects', async () => {
    const { name } = await createDirectoryBucket();
    await putLiveObject(name, 'folder/a b.txt', 'hello');

    const listing = await expectLive<{ objects: { key: string; storageClass: string }[] }>(
      200,
      `/buckets/${name}/objects?prefix=${encodeURIComponent('folder/')}`,
    );
    await expectLive(409, `/directory-buckets/${name}`, 'DELETE');
    const emptied = await expectLive(200, `/directory-buckets/${name}/empty`, 'POST');
    await expectLive(204, `/directory-buckets/${name}`, 'DELETE');

    expect(listing.objects).toMatchObject([
      { key: 'folder/a b.txt', storageClass: 'EXPRESS_ONEZONE' },
    ]);
    expect(emptied).toEqual({ deletedCount: 1 });
    await expectLive(404, `/directory-buckets/${name}`);
  });

  it('should upload, edit and copy objects without ACLs or other storage classes', async () => {
    const { name } = await createDirectoryBucket();
    const generalBucket = await createLiveBucket('dircopy');
    generalPurposeNames.push(generalBucket);
    const uploadSettings = encodeURIComponent(JSON.stringify({ storageClass: 'EXPRESS_ONEZONE' }));
    const upload = await liveS3App.request(
      `/api/s3/buckets/${name}/object?key=a.txt&settings=${uploadSettings}`,
      { method: 'PUT', body: 'hello' },
    );
    const targets = { objects: [{ key: 'a.txt' }], prefixes: [] };
    const actions = `/buckets/${name}/object-actions`;

    const metadata = await expectLive(200, `${actions}/metadata`, 'POST', {
      targets,
      mode: 'add',
      metadata: { user: { team: 's3' } },
    });
    const toGeneral = await expectLive(200, `${actions}/copy`, 'POST', {
      targets,
      destinationBucket: generalBucket,
      destinationPrefix: '',
      copiesSettings: true,
    });
    const back = await expectLive(200, `/buckets/${generalBucket}/object-actions/copy`, 'POST', {
      targets,
      destinationBucket: name,
      destinationPrefix: 'back/',
      copiesSettings: true,
    });
    const copied = await expectLive<{ object: { storageClass: string | null } }>(
      200,
      `/buckets/${generalBucket}/object?key=a.txt`,
    );

    expect(upload.status).toBe(201);
    for (const result of [metadata, toGeneral, back]) {
      expect(result).toEqual({ succeededCount: 1, failed: [] });
    }
    // HeadObject leaves out the Standard storage class
    expect(copied.object.storageClass).toBeNull();
  });

  it('should copy and move a tagged object into a directory bucket without its tags', async () => {
    const { name } = await createDirectoryBucket();
    const generalBucket = await createLiveBucket('dirtags');
    generalPurposeNames.push(generalBucket);
    await putLiveObject(generalBucket, 'a.txt', 'hello');
    await putLiveObject(generalBucket, 'b.txt', 'hello');
    const actions = `/buckets/${generalBucket}/object-actions`;
    const allObjects = { objects: [{ key: 'a.txt' }, { key: 'b.txt' }], prefixes: [] };
    await expectLive(200, `${actions}/tags`, 'POST', {
      targets: allObjects,
      mode: 'add',
      tags: { team: 's3' },
    });
    const destination = { destinationBucket: name, destinationPrefix: 'in/' };

    const withSettings = await expectLive(200, `${actions}/copy`, 'POST', {
      targets: { objects: [{ key: 'a.txt' }], prefixes: [] },
      ...destination,
      copiesSettings: true,
    });
    const plain = await expectLive(200, `${actions}/copy`, 'POST', {
      targets: { objects: [{ key: 'a.txt' }], prefixes: [] },
      destinationBucket: name,
      destinationPrefix: 'plain/',
      copiesSettings: false,
    });
    const moved = await expectLive(200, `${actions}/move`, 'POST', {
      targets: { objects: [{ key: 'b.txt' }], prefixes: [] },
      ...destination,
      copiesSettings: true,
    });

    for (const result of [withSettings, plain, moved]) {
      expect(result).toEqual({ succeededCount: 1, failed: [] });
    }
    for (const key of ['in/a.txt', 'in/b.txt', 'plain/a.txt']) {
      await expectLive(200, `/buckets/${name}/object?key=${encodeURIComponent(key)}`);
    }
    await expectLive(404, `/buckets/${generalBucket}/object?key=b.txt`);
  });

  it('should change the encryption, the tags and the policy', async () => {
    const { name } = await createDirectoryBucket();
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3express:CreateSession',
          Resource: '*',
        },
      ],
    });

    await expectLive(204, `/directory-buckets/${name}/encryption`, 'PUT', { type: 'aws:kms' });
    await expectLive(204, `/directory-buckets/${name}/tags`, 'PUT', { tags: { stage: 'dev' } });
    await expectLive(204, `/directory-buckets/${name}/policy`, 'PUT', { policy });
    const changed = await getDirectoryBucket(name);
    await expectLive(204, `/directory-buckets/${name}/policy`, 'DELETE');

    expect(changed).toMatchObject({ encryption: { type: 'aws:kms' }, tags: { stage: 'dev' } });
    expect(changed.policy).toContain('s3express:CreateSession');
    expect((await getDirectoryBucket(name)).policy).toBeNull();
  });

  it('should store lifecycle rules and remove them all again', async () => {
    const { name } = await createDirectoryBucket();
    const path = `/directory-buckets/${name}/lifecycle`;
    const rules = [
      {
        id: 'logs',
        isEnabled: true,
        prefix: 'logs/',
        objectSizeGreaterThan: 10,
        objectSizeLessThan: 1000,
        expirationDays: 7,
        abortIncompleteUploadDays: null,
      },
      {
        id: 'uploads',
        isEnabled: false,
        prefix: '',
        objectSizeGreaterThan: null,
        objectSizeLessThan: null,
        expirationDays: null,
        abortIncompleteUploadDays: 3,
      },
    ];

    const before = await expectLive<{ rules: unknown[] }>(200, path);
    await expectLive(204, path, 'PUT', { rules });
    const stored = await expectLive<{ rules: unknown[] }>(200, path);
    await expectLive(204, path, 'PUT', { rules: [] });

    expect(before.rules).toEqual([]);
    expect(stored.rules).toEqual(rules);
    expect(await expectLive(200, path)).toEqual({ rules: [] });
  });

  it('should add and delete request metrics filters and refuse a taken name', async () => {
    const { name } = await createDirectoryBucket();
    const path = `/directory-buckets/${name}/metrics`;

    await expectLive(204, `${path}/all`, 'PUT', { prefix: null });
    await expectLive(204, `${path}/logs`, 'PUT', { prefix: 'logs/' });
    await expectLive(409, `${path}/logs`, 'PUT', { prefix: 'archive/' });
    const stored = await expectLive<{ filters: unknown[] }>(200, path);
    await expectLive(204, `${path}/all`, 'DELETE');
    await expectLive(204, `${path}/logs`, 'DELETE');

    expect(stored.filters).toEqual([
      { name: 'all', prefix: null, accessPointArn: null },
      { name: 'logs', prefix: 'logs/', accessPointArn: null },
    ]);
    expect(await expectLive(200, path)).toEqual({ filters: [] });
  });

  it('should refuse a name that is taken', async () => {
    const { name } = await createDirectoryBucket();

    await expectLive(409, '/directory-buckets', 'POST', {
      baseName: name.replace(`--${ZONE_ID}--x-s3`, ''),
      availabilityZoneId: ZONE_ID,
    });
  });
});
