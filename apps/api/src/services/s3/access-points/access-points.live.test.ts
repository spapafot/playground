import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  removeLiveBucket,
} from '../shared/live-test-helpers.js';
import type { AccessPointDetail, AccessPointSummary } from './access-points-service.js';

const BLOCK_ALL = {
  blockPublicAcls: true,
  ignorePublicAcls: true,
  blockPublicPolicy: true,
  restrictPublicBuckets: true,
};
const ACCOUNT_ROOT = 'arn:aws:iam::000000000000:root';

let bucket = '';
const names: string[] = [];

function policyFor(arn: string, principal: string | { AWS: string }): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: principal,
        Action: 's3:GetObject',
        Resource: `${arn}/object/*`,
      },
    ],
  });
}

async function createAccessPoint(input: object = {}): Promise<AccessPointDetail> {
  const name = uniqueName('lc-s3a-ap');
  names.push(name);
  const { accessPoint } = await expectLive<{ accessPoint: AccessPointDetail }>(
    201,
    '/access-points',
    'POST',
    { name, bucket, publicAccessBlock: BLOCK_ALL, ...input },
  );
  return accessPoint;
}

describeLive('S3 access points against the emulator', () => {
  beforeAll(async () => {
    bucket = await createLiveBucket('ap');
  });

  afterAll(async () => {
    for (const name of names) {
      await callRoute(liveS3App, `/api/s3/access-points/${name}`, 'DELETE');
    }
    await removeLiveBucket(bucket);
  });

  it('should create an access point that reads the objects of its bucket', async () => {
    const accessPoint = await createAccessPoint({ tags: { team: 's3' } });
    await liveS3App.request(`/api/s3/buckets/${bucket}/object?key=hello.txt`, {
      method: 'PUT',
      body: 'hello',
    });

    expect(accessPoint).toMatchObject({
      bucket,
      networkOrigin: 'Internet',
      publicAccessBlock: BLOCK_ALL,
      policy: null,
      tags: { team: 's3' },
    });
    const listing = await expectLive<{ objects: { key: string }[] }>(
      200,
      `/buckets/${accessPoint.alias}/objects`,
    );
    expect(listing.objects.map((object) => object.key)).toEqual(['hello.txt']);
  });

  it('should list the access points of one bucket only', async () => {
    const accessPoint = await createAccessPoint({ vpcId: 'vpc-0123456789abcdef0' });
    const otherBucket = await createLiveBucket('ap-other');

    const ofBucket = await expectLive<{ accessPoints: AccessPointSummary[] }>(
      200,
      `/access-points?bucket=${bucket}`,
    );
    const ofOther = await expectLive<{ accessPoints: AccessPointSummary[] }>(
      200,
      `/access-points?bucket=${otherBucket}`,
    );
    await removeLiveBucket(otherBucket);

    expect(ofBucket.accessPoints).toContainEqual(
      expect.objectContaining({
        name: accessPoint.name,
        networkOrigin: 'VPC',
        vpcId: 'vpc-0123456789abcdef0',
      }),
    );
    expect(ofOther.accessPoints).toEqual([]);
  });

  it('should store and delete a policy, and refuse a public one', async () => {
    const { name, arn } = await createAccessPoint();

    const refused = await expectLive<{ error: { message: string } }>(
      403,
      `/access-points/${name}/policy`,
      'PUT',
      { policy: policyFor(arn, '*') },
    );
    await expectLive(204, `/access-points/${name}/policy`, 'PUT', {
      policy: policyFor(arn, { AWS: ACCOUNT_ROOT }),
    });
    const stored = await expectLive<{ accessPoint: AccessPointDetail }>(
      200,
      `/access-points/${name}`,
    );
    await expectLive(204, `/access-points/${name}/policy`, 'DELETE');
    const cleared = await expectLive<{ accessPoint: AccessPointDetail }>(
      200,
      `/access-points/${name}`,
    );

    expect(refused.error.message).toMatch(/^This access point blocks public policies/);
    expect(stored.accessPoint.policy).toContain(ACCOUNT_ROOT);
    expect(stored.accessPoint.isPolicyPublic).toBe(false);
    expect(cleared.accessPoint.policy).toBeNull();
  });

  it('should leave no access point behind when its policy is refused', async () => {
    const name = uniqueName('lc-s3a-ap');

    await expectLive(400, '/access-points', 'POST', {
      name,
      bucket,
      publicAccessBlock: BLOCK_ALL,
      policy: policyFor('arn:aws:s3:::other', { AWS: ACCOUNT_ROOT }),
    });

    await expectLive(404, `/access-points/${name}`);
  });

  it('should replace the tags and answer 404 after a delete', async () => {
    const { name } = await createAccessPoint({ tags: { old: '1', kept: '1' } });

    await expectLive(204, `/access-points/${name}/tags`, 'PUT', { tags: { kept: '2', new: '' } });
    const tagged = await expectLive<{ accessPoint: AccessPointDetail }>(
      200,
      `/access-points/${name}`,
    );
    await expectLive(204, `/access-points/${name}`, 'DELETE');

    expect(tagged.accessPoint.tags).toEqual({ kept: '2', new: '' });
    await expectLive(404, `/access-points/${name}`);
  });
});
