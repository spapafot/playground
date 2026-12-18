import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import { expectLive, liveS3App, putLiveObject } from '../shared/live-test-helpers.js';
import type { AccessPointDetail, AccessPointSummary } from './access-points-service.js';

const ZONE_ID = 'use1-az4';
const BLOCK_ALL = {
  blockPublicAcls: true,
  ignorePublicAcls: true,
  blockPublicPolicy: true,
  restrictPublicBuckets: true,
};

let bucket = '';
const names: string[] = [];

async function createAccessPoint(input: object = {}): Promise<AccessPointDetail> {
  const name = `${uniqueName('lc-s3a-dap')}--${ZONE_ID}--xa-s3`;
  names.push(name);
  const { accessPoint } = await expectLive<{ accessPoint: AccessPointDetail }>(
    201,
    '/access-points',
    'POST',
    { name, bucket, publicAccessBlock: BLOCK_ALL, ...input },
  );
  return accessPoint;
}

describeLive('S3 access points for directory buckets against the emulator', () => {
  beforeAll(async () => {
    const created = await expectLive<{ bucket: { name: string } }>(
      201,
      '/directory-buckets',
      'POST',
      { baseName: uniqueName('lc-s3a-dapb'), availabilityZoneId: ZONE_ID },
    );
    bucket = created.bucket.name;
  });

  afterAll(async () => {
    for (const name of names) {
      await callRoute(liveS3App, `/api/s3/access-points/${name}`, 'DELETE');
    }
    await callRoute(liveS3App, `/api/s3/directory-buckets/${bucket}/empty`, 'POST');
    await callRoute(liveS3App, `/api/s3/directory-buckets/${bucket}`, 'DELETE');
  });

  it('should create an access point with a scope and list it as a directory one', async () => {
    const accessPoint = await createAccessPoint({
      scope: { prefixes: ['logs/*'], permissions: ['GetObject', 'ListBucket'] },
    });

    const listing = await expectLive<{ accessPoints: AccessPointSummary[] }>(
      200,
      `/access-points?bucket=${bucket}`,
    );

    expect(accessPoint).toMatchObject({
      bucket,
      bucketType: 'directory',
      scope: { prefixes: ['logs/*'], permissions: ['GetObject', 'ListBucket'] },
    });
    expect(accessPoint.arn).toContain(':s3express:');
    expect(listing.accessPoints).toEqual([
      expect.objectContaining({ name: accessPoint.name, bucketType: 'directory' }),
    ]);
  });

  it('should replace the scope and remove it again', async () => {
    const { name } = await createAccessPoint();
    const path = `/access-points/${name}`;

    await expectLive(204, `${path}/scope`, 'PUT', { prefixes: ['a/', 'b/*'], permissions: [] });
    const scoped = await expectLive<{ accessPoint: AccessPointDetail }>(200, path);
    await expectLive(204, `${path}/scope`, 'PUT', { prefixes: [], permissions: [] });
    const open = await expectLive<{ accessPoint: AccessPointDetail }>(200, path);

    expect(scoped.accessPoint.scope).toEqual({ prefixes: ['a/', 'b/*'], permissions: [] });
    expect(open.accessPoint.scope).toEqual({ prefixes: [], permissions: [] });
  });

  it('should read the objects of its bucket through the access point name', async () => {
    const { name } = await createAccessPoint();
    await putLiveObject(bucket, 'hello.txt', 'hello');

    const listing = await expectLive<{ objects: { key: string }[] }>(
      200,
      `/buckets/${name}/objects`,
    );

    expect(listing.objects.map((object) => object.key)).toContain('hello.txt');
  });
});
