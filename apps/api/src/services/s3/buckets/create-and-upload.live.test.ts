import { createHash } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ObjectDetails } from '../objects/object-details.js';
import type { BucketPermissions } from '../permissions/permissions-service.js';
import type { BucketProperties } from '../properties/properties-service.js';
import type { AccessControlList } from '../s3-acl.js';
import { putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';

const REGIONAL_SUFFIX = '-000000000000-us-east-1-an';
const MULTIPART_SIZE_BYTES = 17 * 1024 * 1024;

describeLive('S3 bucket creation and upload settings on the emulator', () => {
  const bucket = uniqueName('lc-s3b-create');
  const regionalBucket = `${uniqueName('lc-s3b-ns')}${REGIONAL_SUFFIX}`;
  const path = `/buckets/${bucket}`;

  afterAll(async () => {
    await removeBuckets([bucket, regionalBucket]);
  });

  it('should create a bucket with every setting of the form', async () => {
    const created = await sendS3('/buckets', 'POST', {
      name: bucket,
      namespace: 'global',
      ownership: 'BucketOwnerPreferred',
      publicAccessBlock: {
        blockPublicAcls: false,
        ignorePublicAcls: false,
        blockPublicPolicy: true,
        restrictPublicBuckets: true,
      },
      versioning: true,
      encryption: { type: 'aws:kms', kmsKeyId: 'alias/aws/s3', bucketKeyEnabled: true },
      tags: { team: 'storage' },
    });

    const { body: properties } = await sendS3<BucketProperties>(`${path}/properties`);
    const { body: permissions } = await sendS3<BucketPermissions>(`${path}/permissions`);
    expect(created.status).toBe(201);
    expect(properties.versioning).toMatchObject({ value: { status: 'Enabled' } });
    expect(properties.tags).toMatchObject({ value: { team: 'storage' } });
    expect(properties.encryption).toMatchObject({
      value: { type: 'aws:kms', bucketKeyEnabled: true, isSseCBlocked: true },
    });
    expect(permissions.ownership).toMatchObject({ value: 'BucketOwnerPreferred' });
    expect(permissions.publicAccessBlock).toMatchObject({
      value: { blockPublicAcls: false, blockPublicPolicy: true },
    });
  });

  it('should refuse a name that is taken instead of changing the bucket', async () => {
    const { status } = await sendS3('/buckets', 'POST', { name: bucket, tags: { team: 'other' } });

    const { body } = await sendS3<BucketProperties>(`${path}/properties`);
    expect(status).toBe(409);
    expect(body.tags).toMatchObject({ value: { team: 'storage' } });
  });

  it('should create a bucket in the account Regional namespace', async () => {
    const created = await sendS3('/buckets', 'POST', {
      name: regionalBucket,
      namespace: 'account-regional',
    });

    expect(created.status).toBe(201);
  });

  it('should upload an object with its settings', async () => {
    const settings = {
      storageClass: 'STANDARD_IA',
      encryption: { type: 'AES256', bucketKeyEnabled: false },
      checksum: {
        algorithm: 'SHA256',
        value: createHash('sha256').update('hello').digest('base64'),
      },
      tags: { team: 'a b', näme: '1+2' },
      metadata: { system: { 'Cache-Control': 'no-cache' }, user: { origin: 'form' } },
      grants: [
        { grantee: 'owner', permissions: ['READ', 'READ_ACP', 'WRITE_ACP'] },
        { grantee: 'everyone', permissions: ['READ'] },
      ],
    };

    await putTextObject(bucket, 'set.txt', 'hello', { settings: JSON.stringify(settings) });

    const { object } = (await sendS3<{ object: ObjectDetails }>(`${path}/object?key=set.txt`)).body;
    const { acl } = (await sendS3<{ acl: AccessControlList }>(`${path}/object/acl?key=set.txt`))
      .body;
    expect(object).toMatchObject({
      storageClass: 'STANDARD_IA',
      contentType: 'text/plain',
      tags: { team: 'a b', näme: '1+2' },
    });
    expect(acl.grants.map((grant) => grant.grantee).sort()).toEqual(['everyone', 'owner']);
  });

  it('should refuse an object whose precalculated checksum is wrong', async () => {
    const checksum = {
      algorithm: 'SHA256',
      value: createHash('sha256').update('other').digest('base64'),
    };

    await expect(
      putTextObject(bucket, 'bad.txt', 'hello', { settings: JSON.stringify({ checksum }) }),
    ).rejects.toThrow('did not match the calculated checksum');
  });

  it('should keep the settings of an object it uploads in parts', async () => {
    const settings = {
      storageClass: 'GLACIER_IR',
      checksum: { algorithm: 'CRC64NVME' },
      tags: { size: 'large' },
      grants: [{ grantee: 'everyone', permissions: ['READ'] }],
    };
    const search = new URLSearchParams({ key: 'large.bin', settings: JSON.stringify(settings) });

    const response = await liveApp().request(`/api/s3${path}/object?${search}`, {
      method: 'PUT',
      body: new Uint8Array(MULTIPART_SIZE_BYTES),
    });

    const { object } = (await sendS3<{ object: ObjectDetails }>(`${path}/object?key=large.bin`))
      .body;
    const { acl } = (await sendS3<{ acl: AccessControlList }>(`${path}/object/acl?key=large.bin`))
      .body;
    expect(response.status).toBe(201);
    expect(object).toMatchObject({
      size: MULTIPART_SIZE_BYTES,
      storageClass: 'GLACIER_IR',
      tags: { size: 'large' },
    });
    expect(acl.grants).toMatchObject([{ grantee: 'everyone', permissions: ['READ'] }]);
  });
});
