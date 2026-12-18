import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { callRoute } from '../shared/area-test-context.js';
import {
  createLiveBucket,
  expectLive,
  liveS3App,
  removeLiveBucket,
} from '../shared/live-test-helpers.js';
import type { TableBucketDetail } from './table-buckets-service.js';
import type { ReplicationConfiguration, TableReplication } from './table-replication.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-s3a-table-replication';
const bucketNames: string[] = [];

async function createTableBucket(): Promise<TableBucketDetail> {
  const { bucket } = await expectLive<{ bucket: TableBucketDetail }>(
    201,
    '/table-buckets',
    'POST',
    { name: uniqueName('lc-s3a-tset') },
  );
  bucketNames.push(bucket.name);
  return bucket;
}

describeLive('S3 table bucket settings against the emulator', () => {
  afterAll(async () => {
    for (const bucketName of bucketNames) {
      const path = `/api/s3/table-buckets/${bucketName}`;
      await callRoute(liveS3App, `${path}/tables/sales/orders/replication`, 'DELETE');
      await callRoute(liveS3App, `${path}/tables/sales/orders`, 'DELETE');
      await callRoute(liveS3App, `${path}/namespaces/sales`, 'DELETE');
      await callRoute(liveS3App, `${path}/replication`, 'DELETE');
      await callRoute(liveS3App, path, 'DELETE');
    }
  });

  it('should replicate a bucket and a table and report the table as pending', async () => {
    const source = await createTableBucket();
    const destination = await createTableBucket();
    const bucketPath = `/table-buckets/${source.name}`;
    const tablePath = `${bucketPath}/tables/sales/orders`;
    await expectLive(201, `${bucketPath}/namespaces`, 'POST', { name: 'sales' });
    await expectLive(201, `${bucketPath}/tables`, 'POST', { name: 'orders', namespace: 'sales' });
    const replication = {
      roleArn: ROLE_ARN,
      destinations: [{ bucketArn: destination.arn, publishMetrics: true }],
    };

    await expectLive(204, `${bucketPath}/replication`, 'PUT', replication);
    const forBucket = await expectLive<{ replication: ReplicationConfiguration }>(
      200,
      `${bucketPath}/replication`,
    );
    const inherited = await expectLive<{ replication: TableReplication }>(
      200,
      `${tablePath}/replication`,
    );
    await expectLive(204, `${tablePath}/replication`, 'PUT', {
      ...replication,
      destinations: [{ bucketArn: destination.arn, publishMetrics: false }],
    });
    const own = await expectLive<{ replication: TableReplication }>(
      200,
      `${tablePath}/replication`,
    );
    await expectLive(204, `${tablePath}/replication`, 'DELETE');
    await expectLive(204, `${bucketPath}/replication`, 'DELETE');

    expect(forBucket.replication).toMatchObject(replication);
    expect(inherited.replication).toMatchObject({
      configuration: null,
      destinations: [{ bucketArn: destination.arn, status: 'pending' }],
    });
    expect(own.replication.configuration?.destinations).toEqual([
      { bucketArn: destination.arn, publishMetrics: false },
    ]);
    expect(await expectLive(200, `${bucketPath}/replication`)).toEqual({ replication: null });
  });

  it('should turn request metrics and server access logging on and off', async () => {
    const { name } = await createTableBucket();
    const logBucket = await createLiveBucket('table-logs');
    const path = `/table-buckets/${name}`;
    const logging = {
      targetBucket: logBucket,
      targetPrefix: 'tables/',
      partitionDateSource: 'EventTime',
    };

    try {
      await expectLive(204, `${path}/request-metrics`, 'PUT', { isEnabled: true });
      const metricsOn = await expectLive(200, `${path}/request-metrics`);
      await expectLive(204, `${path}/request-metrics`, 'PUT', { isEnabled: false });
      await expectLive(204, `${path}/logging`, 'PUT', { logging });
      const loggingOn = await expectLive(200, `${path}/logging`);
      await expectLive(204, `${path}/logging`, 'PUT', { logging: null });

      expect(metricsOn).toEqual({ isEnabled: true });
      expect(await expectLive(200, `${path}/request-metrics`)).toEqual({ isEnabled: false });
      expect(loggingOn).toEqual({ logging });
      expect(await expectLive(200, `${path}/logging`)).toEqual({ logging: null });
    } finally {
      await removeLiveBucket(logBucket);
    }
  });

  it('should change the default storage class of new tables', async () => {
    const { name } = await createTableBucket();

    await expectLive(204, `/table-buckets/${name}/storage-class`, 'PUT', {
      storageClass: 'INTELLIGENT_TIERING',
    });
    const { bucket } = await expectLive<{ bucket: TableBucketDetail }>(
      200,
      `/table-buckets/${name}`,
    );

    expect(bucket.storageClass).toBe('INTELLIGENT_TIERING');
  });
});
