import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { getFromEmulator, putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';
import type { BucketProperties } from './properties-service.js';

const KMS_MANAGED_KEY = 'alias/aws/s3';

describeLive('S3 bucket properties on the emulator', () => {
  const bucket = uniqueName('lc-s3b-prop');
  const path = `/buckets/${bucket}`;

  async function getProperties(): Promise<BucketProperties> {
    return (await sendS3<BucketProperties>(`${path}/properties`)).body;
  }

  async function put(segment: string, body: unknown): Promise<number> {
    return (await sendS3(`${path}/${segment}`, 'PUT', body)).status;
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket });
  });

  afterAll(async () => {
    await removeBuckets([bucket]);
  });

  it('should start with the defaults of a new bucket', async () => {
    const properties = await getProperties();

    expect(properties.encryption).toMatchObject({ value: { type: 'AES256', isSseCBlocked: true } });
    expect(properties.abac).toEqual({ status: 'ok', value: { enabled: false } });
    expect(properties.website).toEqual({ status: 'ok', value: null });
    expect(properties.accessLogging).toEqual({ status: 'ok', value: null });
  });

  it('should keep changing tags while ABAC is enabled', async () => {
    expect(await put('tags', { tags: { team: 'web', stage: 'test' } })).toBe(204);
    expect(await put('abac', { enabled: true })).toBe(204);
    expect(await put('tags', { tags: { team: 'api' } })).toBe(204);

    const properties = await getProperties();
    expect(properties.abac).toEqual({ status: 'ok', value: { enabled: true } });
    expect(properties.tags).toEqual({ status: 'ok', value: { team: 'api' } });

    expect(await put('abac', { enabled: false })).toBe(204);
    expect(await put('tags', { tags: {} })).toBe(204);
    expect((await getProperties()).tags).toEqual({ status: 'ok', value: {} });
  });

  it('should encrypt new objects the way the default encryption says', async () => {
    const encryption = {
      type: 'aws:kms',
      kmsKeyId: KMS_MANAGED_KEY,
      bucketKeyEnabled: true,
      isSseCBlocked: false,
    };

    expect(await put('encryption', encryption)).toBe(204);
    await putTextObject(bucket, 'secret.txt', 'secret');

    expect((await getProperties()).encryption).toEqual({ status: 'ok', value: encryption });
    const { body } = await sendS3(`${path}/object?key=secret.txt`);
    expect(body).toMatchObject({
      object: { encryption: { type: 'aws:kms', bucketKeyEnabled: true } },
    });
  });

  it('should store an archive configuration and delete it again', async () => {
    const configuration = {
      name: 'old-reports',
      enabled: true,
      filter: { prefix: 'reports/', tags: { kind: 'report' } },
      archiveAccessDays: 90,
      deepArchiveAccessDays: 180,
    };

    expect(await put('archive-configurations', configuration)).toBe(204);
    expect((await getProperties()).archiveConfigurations).toEqual({
      status: 'ok',
      value: [configuration],
    });

    await sendS3(`${path}/archive-configurations/old-reports`, 'DELETE');
    expect((await getProperties()).archiveConfigurations).toEqual({ status: 'ok', value: [] });
  });

  it('should store access logging, transfer acceleration and requester pays', async () => {
    const logging = { targetBucket: bucket, targetPrefix: 'logs/', keyFormat: 'event-time' };

    expect(await put('access-logging', { logging })).toBe(204);
    expect(await put('transfer-acceleration', { enabled: true })).toBe(204);
    expect(await put('requester-pays', { enabled: true })).toBe(204);

    const properties = await getProperties();
    expect(properties.accessLogging).toEqual({ status: 'ok', value: logging });
    expect(properties.transferAcceleration).toEqual({ status: 'ok', value: { enabled: true } });
    expect(properties.requesterPays).toEqual({ status: 'ok', value: { enabled: true } });

    expect(await put('access-logging', { logging: null })).toBe(204);
    expect((await getProperties()).accessLogging).toEqual({ status: 'ok', value: null });
  });

  it('should enable Object Lock on a versioned bucket only', async () => {
    const defaultRetention = { mode: 'GOVERNANCE', period: 1, unit: 'days' };

    expect(await put('object-lock', { defaultRetention })).toBe(409);
    expect(await put('versioning', { enabled: true })).toBe(204);
    expect(await put('object-lock', { defaultRetention })).toBe(204);
    expect((await getProperties()).objectLock).toEqual({
      status: 'ok',
      value: { enabled: true, defaultRetention },
    });

    // Objects written while a retention applies could not be deleted after the test
    expect(await put('object-lock', { defaultRetention: null })).toBe(204);
    expect((await getProperties()).objectLock).toEqual({
      status: 'ok',
      value: { enabled: true, defaultRetention: null },
    });
  });

  it('should serve a public bucket as a website at the endpoint it reports', async () => {
    await put('encryption', {
      type: 'AES256',
      kmsKeyId: null,
      bucketKeyEnabled: false,
      isSseCBlocked: true,
    });
    await put('requester-pays', { enabled: false });
    await putTextObject(bucket, 'index.html', 'home page');
    await putTextObject(bucket, 'missing.html', 'nothing here');
    expect(
      await put('website', {
        hostingType: 'host',
        indexDocument: 'index.html',
        errorDocument: 'missing.html',
        redirectionRules: [],
      }),
    ).toBe(204);
    const { website } = await getProperties();
    const endpoint = website.status === 'ok' ? (website.value?.endpoint ?? '') : '';

    const privateResponse = await getFromEmulator(endpoint);
    await put('public-access-block', {
      blockPublicAcls: false,
      ignorePublicAcls: false,
      blockPublicPolicy: false,
      restrictPublicBuckets: false,
    });
    await put('policy', {
      policy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: '*',
            Action: 's3:GetObject',
            Resource: `arn:aws:s3:::${bucket}/*`,
          },
        ],
      }),
    });

    expect(privateResponse.status).toBe(403);
    expect(await getFromEmulator(endpoint)).toEqual({ status: 200, body: 'home page' });
    expect((await getFromEmulator(`${endpoint}nowhere`)).body).toBe('nothing here');

    expect((await sendS3(`${path}/website`, 'DELETE')).status).toBe(204);
    expect((await getProperties()).website).toEqual({ status: 'ok', value: null });
  });
});
