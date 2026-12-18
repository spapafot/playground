import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import { expectLive, liveS3App } from '../shared/live-test-helpers.js';
import type { NamespaceSummary } from './namespaces-service.js';
import type { TableBucketDetail } from './table-buckets-service.js';
import type { TableDetail, TableSummary } from './tables-service.js';

const NAMESPACE = 'sales';
const bucketNames: string[] = [];

async function createTableBucket(input: object = {}): Promise<TableBucketDetail> {
  const { bucket } = await expectLive<{ bucket: TableBucketDetail }>(
    201,
    '/table-buckets',
    'POST',
    {
      name: uniqueName('lc-s3a-tables'),
      ...input,
    },
  );
  bucketNames.push(bucket.name);
  return bucket;
}

async function createBucketWithTable(): Promise<{ bucketName: string; table: TableDetail }> {
  const { name: bucketName } = await createTableBucket();
  await expectLive(201, `/table-buckets/${bucketName}/namespaces`, 'POST', { name: NAMESPACE });
  const { table } = await expectLive<{ table: TableDetail }>(
    201,
    `/table-buckets/${bucketName}/tables`,
    'POST',
    {
      name: 'orders',
      namespace: NAMESPACE,
      columns: [
        { name: 'id', type: 'long', isRequired: true },
        { name: 'price', type: 'decimal(10,2)', isRequired: false },
      ],
      tags: { team: 's3' },
    },
  );
  return { bucketName, table };
}

async function getTable(bucketName: string, name: string): Promise<TableDetail> {
  const path = `/table-buckets/${bucketName}/tables/${NAMESPACE}/${name}`;
  return (await expectLive<{ table: TableDetail }>(200, path)).table;
}

describeLive('S3 table buckets against the emulator', () => {
  afterAll(async () => {
    for (const bucketName of bucketNames) {
      const path = `/api/s3/table-buckets/${bucketName}`;
      const { status, body } = await callRoute(liveS3App, `${path}/tables`);
      if (status !== 200) continue;
      for (const { namespace, name } of (body as { tables: TableSummary[] }).tables) {
        await callRoute(liveS3App, `${path}/tables/${namespace}/${name}`, 'DELETE');
      }
      const namespaces = await callRoute(liveS3App, `${path}/namespaces`);
      for (const { name } of (namespaces.body as { namespaces: NamespaceSummary[] }).namespaces) {
        await callRoute(liveS3App, `${path}/namespaces/${name}`, 'DELETE');
      }
      await callRoute(liveS3App, path, 'DELETE');
    }
  });

  it('should create, list, change and delete a table bucket', async () => {
    const { name, arn } = await createTableBucket({
      storageClass: 'INTELLIGENT_TIERING',
      tags: { team: 's3', old: '1' },
    });
    const path = `/table-buckets/${name}`;
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: 'arn:aws:iam::000000000000:root' },
          Action: 's3tables:ListNamespaces',
          Resource: arn,
        },
      ],
    });

    await expectLive(204, `${path}/file-removal`, 'PUT', {
      isEnabled: true,
      unreferencedDays: 5,
      nonCurrentDays: 12,
    });
    await expectLive(204, `${path}/policy`, 'PUT', { policy });
    await expectLive(204, `${path}/tags`, 'PUT', { tags: { team: 'data' } });
    await expectLive(204, `${path}/encryption`, 'PUT', { type: 'AES256' });
    const { buckets } = await expectLive<{ buckets: { name: string }[] }>(200, '/table-buckets');
    const { bucket } = await expectLive<{ bucket: TableBucketDetail }>(200, path);
    await expectLive(204, `${path}/policy`, 'DELETE');
    await expectLive(204, path, 'DELETE');

    expect(buckets.map((item) => item.name)).toContain(name);
    expect(bucket).toMatchObject({
      storageClass: 'INTELLIGENT_TIERING',
      fileRemoval: { isEnabled: true, unreferencedDays: 5, nonCurrentDays: 12 },
      tags: { team: 'data' },
    });
    expect(bucket.policy).toContain('s3tables:ListNamespaces');
    await expectLive(404, path);
  });

  it('should change the tags of a table bucket that has a tag AWS reserves', async () => {
    const { name } = await createTableBucket({ tags: { 'aws:owner': 'x', team: 's3' } });
    const path = `/table-buckets/${name}`;

    await expectLive(204, `${path}/tags`, 'PUT', { tags: { 'aws:owner': 'x', env: 'dev' } });
    await expectLive(204, `${path}/tags`, 'PUT', { tags: {} });
    const { bucket } = await expectLive<{ bucket: TableBucketDetail }>(200, path);

    expect(bucket.tags).toEqual({ 'aws:owner': 'x' });
  });

  it('should show the columns and the maintenance of a table', async () => {
    const { bucketName, table } = await createBucketWithTable();
    const path = `/table-buckets/${bucketName}/tables/${NAMESPACE}/orders`;

    await expectLive(204, `${path}/compaction`, 'PUT', {
      isEnabled: true,
      targetFileSizeMB: 128,
      strategy: 'binpack',
    });
    await expectLive(204, `${path}/snapshots`, 'PUT', {
      isEnabled: false,
      minSnapshotsToKeep: 2,
      maxSnapshotAgeHours: 48,
    });
    await expectLive(204, `${path}/tags`, 'PUT', { tags: {} });

    expect(table).toMatchObject({
      columns: [
        { name: 'id', type: 'long', isRequired: true },
        { name: 'price', type: 'decimal(10,2)', isRequired: false },
      ],
      tags: { team: 's3' },
      jobs: { compaction: { status: 'Not_Yet_Run' } },
    });
    expect(await getTable(bucketName, 'orders')).toMatchObject({
      compaction: { isEnabled: true, targetFileSizeMB: 128, strategy: 'binpack' },
      snapshots: { isEnabled: false, minSnapshotsToKeep: 2, maxSnapshotAgeHours: 48 },
      tags: {},
    });
  });

  it('should rename a table and refuse to delete what is not empty', async () => {
    const { bucketName } = await createBucketWithTable();
    const path = `/table-buckets/${bucketName}`;

    await expectLive(204, `${path}/tables/${NAMESPACE}/orders/name`, 'PUT', { name: 'orders_v2' });
    await expectLive(400, `${path}/namespaces/${NAMESPACE}`, 'DELETE');
    await expectLive(400, path, 'DELETE');
    const { tables } = await expectLive<{ tables: TableSummary[] }>(200, `${path}/tables`);
    await expectLive(204, `${path}/tables/${NAMESPACE}/orders_v2`, 'DELETE');
    await expectLive(204, `${path}/namespaces/${NAMESPACE}`, 'DELETE');

    expect(tables).toMatchObject([{ name: 'orders_v2', namespace: NAMESPACE }]);
    await expectLive(404, `${path}/tables/${NAMESPACE}/orders_v2`);
  });
});
