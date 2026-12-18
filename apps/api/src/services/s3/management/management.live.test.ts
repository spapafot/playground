import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';
import type { BucketManagement } from './management-service.js';

const REPLICATION_TIMEOUT_MS = 20_000;

describeLive('S3 bucket management on the emulator', () => {
  const bucket = uniqueName('lc-s3b-mgmt');
  const replicas = uniqueName('lc-s3b-repl');
  const roleName = uniqueName('lc-s3b-role');
  const path = `/buckets/${bucket}`;
  const lifecycleRule = {
    name: 'old logs',
    enabled: true,
    filter: { prefix: 'logs/', tags: { kind: 'log' }, minObjectSize: 10, maxObjectSize: 5000 },
    transitions: [
      { days: 30, storageClass: 'STANDARD_IA' },
      { days: 90, storageClass: 'GLACIER' },
    ],
    expirationDays: 365,
    deletesExpiredDeleteMarkers: false,
    noncurrentTransitions: [{ days: 30, newerVersions: 2, storageClass: 'GLACIER_IR' }],
    noncurrentExpiration: { days: 100, newerVersions: 5 },
    abortIncompleteUploadsDays: null,
  };
  const replicationRule = {
    name: 'copy all',
    enabled: true,
    priority: 0,
    filter: { prefix: '', tags: {} },
    destinationBucket: replicas,
    storageClass: 'STANDARD_IA',
    replicaKmsKeyId: null,
    replicationTimeControl: true,
    metrics: true,
    deleteMarkers: true,
    replicaModifications: true,
  };

  async function getManagement(): Promise<BucketManagement> {
    return (await sendS3<BucketManagement>(`${path}/management`)).body;
  }

  beforeAll(async () => {
    for (const name of [bucket, replicas]) {
      await sendS3('/buckets', 'POST', { name, versioning: true });
    }
  });

  afterAll(async () => {
    await sendS3(`${path}/replication-rules`, 'DELETE', { names: ['copy all'] });
    await removeBuckets([bucket, replicas]);
    await liveApp().request(`/api/iam/roles/${roleName}`, { method: 'DELETE' });
  });

  it('should create, disable and delete a lifecycle rule', async () => {
    expect((await sendS3(`${path}/lifecycle-rules`, 'POST', lifecycleRule)).status).toBe(201);
    expect((await getManagement()).lifecycle).toEqual({
      status: 'ok',
      value: {
        transitionMinimumSize: 'all_storage_classes_128K',
        rules: [{ ...lifecycleRule, usesDates: false }],
      },
    });

    const rulePath = `${path}/lifecycle-rules/${encodeURIComponent(lifecycleRule.name)}`;
    await sendS3(`${rulePath}/status`, 'PUT', { enabled: false });
    await sendS3(`${path}/transition-minimum-size`, 'PUT', {
      transitionMinimumSize: 'varies_by_storage_class',
    });
    expect((await getManagement()).lifecycle).toMatchObject({
      value: { transitionMinimumSize: 'varies_by_storage_class', rules: [{ enabled: false }] },
    });

    await sendS3(`${path}/lifecycle-rules`, 'DELETE', { names: [lifecycleRule.name] });
    expect((await getManagement()).lifecycle).toMatchObject({ value: { rules: [] } });
    const withoutRules = await sendS3(`${path}/transition-minimum-size`, 'PUT', {
      transitionMinimumSize: 'varies_by_storage_class',
    });
    expect(withoutRules.status).toBe(400);
  });

  it('should pass on why S3 refuses a lifecycle rule', async () => {
    const response = await sendS3<{ error: { message: string } }>(
      `${path}/lifecycle-rules`,
      'POST',
      { ...lifecycleRule, abortIncompleteUploadsDays: 7 },
    );

    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain('AbortIncompleteMultipartUpload');
  });

  it(
    'should replicate new objects with a role it created',
    async () => {
      const saved = await sendS3(`${path}/replication-rules`, 'POST', {
        rule: replicationRule,
        role: { mode: 'new', roleName },
      });
      expect(saved.status).toBe(201);
      const { replication } = await getManagement();
      expect(replication).toMatchObject({ status: 'ok', value: { rules: [replicationRule] } });

      await putTextObject(bucket, 'a.txt', 'a');

      await expect
        .poll(async () => (await sendS3(`/buckets/${replicas}/object?key=a.txt`)).body, {
          timeout: REPLICATION_TIMEOUT_MS,
        })
        .toMatchObject({ object: { storageClass: 'STANDARD_IA', replicationStatus: 'REPLICA' } });
    },
    REPLICATION_TIMEOUT_MS * 2,
  );

  it('should keep an inventory configuration', async () => {
    const configuration = {
      name: 'weekly',
      enabled: true,
      prefix: 'logs/',
      includesAllVersions: true,
      destinationBucket: replicas,
      destinationPrefix: 'inventory',
      frequency: 'Weekly',
      format: 'Parquet',
      encryption: { type: 'SSE-S3' },
      optionalFields: ['Size', 'StorageClass'],
    };

    await sendS3(`${path}/inventory-configurations`, 'PUT', configuration);
    expect((await getManagement()).inventory).toEqual({ status: 'ok', value: [configuration] });

    await sendS3(`${path}/inventory-configurations/weekly`, 'DELETE');
    expect((await getManagement()).inventory).toEqual({ status: 'ok', value: [] });
  });
});
