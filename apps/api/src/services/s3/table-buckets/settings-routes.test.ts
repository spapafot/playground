import {
  DeleteTableBucketMetricsConfigurationCommand,
  DeleteTableReplicationCommand,
  GetTableBucketLoggingCommand,
  GetTableBucketReplicationCommand,
  GetTableCommand,
  GetTableReplicationCommand,
  GetTableReplicationStatusCommand,
  PutTableBucketMetricsConfigurationCommand,
  PutTableBucketReplicationCommand,
  PutTableBucketStorageClassCommand,
  PutTableReplicationCommand,
  S3TablesClient,
} from '@aws-sdk/client-s3tables';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  TEST_ACCOUNT_ID,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createTableBucketsRoutes } from './routes.js';

const tablesMock = mockClient(S3TablesClient);
const BUCKET_ARN = `arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:bucket/demo`;
const DESTINATION_ARN = `arn:aws:s3tables:us-east-1:${TEST_ACCOUNT_ID}:bucket/copy`;
const TABLE_ARN = `${BUCKET_ARN}/table/1`;
const ROLE_ARN = `arn:aws:iam::${TEST_ACCOUNT_ID}:role/replication`;
const TABLE_PATH = '/table-buckets/demo/tables/sales/orders';
const REPLICATION = {
  roleArn: ROLE_ARN,
  destinations: [{ bucketArn: DESTINATION_ARN, publishMetrics: true }],
};

const STORED_REPLICATION = { versionToken: 'v1', configuration: { role: ROLE_ARN, rules: [] } };

function routes() {
  return withApiErrors(createTableBucketsRoutes(createTestAreaContext()));
}

describe('S3 table bucket settings routes', () => {
  beforeEach(() => {
    tablesMock.reset();
    tablesMock.on(GetTableCommand).resolves({ tableARN: TABLE_ARN });
  });

  it('should read no replication when the bucket has none', async () => {
    tablesMock.on(GetTableBucketReplicationCommand).rejects(awsError('NotFoundException', 404));

    const response = await callRoute(routes(), '/table-buckets/demo/replication');

    expect(response).toEqual({ status: 200, body: { replication: null } });
  });

  it('should send one rule with lowercase metrics settings', async () => {
    tablesMock.on(PutTableBucketReplicationCommand).resolves({});

    const response = await callRoute(routes(), '/table-buckets/demo/replication', 'PUT', {
      ...REPLICATION,
      destinations: [
        { bucketArn: DESTINATION_ARN, publishMetrics: true },
        { bucketArn: `${DESTINATION_ARN}2`, publishMetrics: false },
      ],
    });

    expect(response.status).toBe(204);
    expect(tablesMock.commandCalls(PutTableBucketReplicationCommand)[0]?.args[0].input).toEqual({
      tableBucketARN: BUCKET_ARN,
      configuration: {
        role: ROLE_ARN,
        rules: [
          {
            destinations: [
              { destinationTableBucketARN: DESTINATION_ARN, metrics: { status: 'enabled' } },
              { destinationTableBucketARN: `${DESTINATION_ARN}2`, metrics: { status: 'disabled' } },
            ],
          },
        ],
      },
    });
  });

  it.each([
    ['no destination', { ...REPLICATION, destinations: [] }],
    ['a role that is no role ARN', { ...REPLICATION, roleArn: 'replication' }],
    [
      'one destination twice',
      { ...REPLICATION, destinations: [...REPLICATION.destinations, ...REPLICATION.destinations] },
    ],
  ])('should refuse %s', async (_, body) => {
    const response = await callRoute(routes(), '/table-buckets/demo/replication', 'PUT', body);

    expect(response.status).toBe(400);
  });

  describe.each([
    {
      resource: 'a table bucket',
      path: '/table-buckets/demo/replication',
      store: () => tablesMock.on(GetTableBucketReplicationCommand).resolves(STORED_REPLICATION),
      refuse: (error: Error) => tablesMock.on(PutTableBucketReplicationCommand).rejects(error),
      savedTokens: () =>
        tablesMock
          .commandCalls(PutTableBucketReplicationCommand)
          .map((call) => call.args[0].input.versionToken),
    },
    {
      resource: 'a table',
      path: `${TABLE_PATH}/replication`,
      store: () => tablesMock.on(GetTableReplicationCommand).resolves(STORED_REPLICATION),
      refuse: (error: Error) => tablesMock.on(PutTableReplicationCommand).rejects(error),
      savedTokens: () =>
        tablesMock
          .commandCalls(PutTableReplicationCommand)
          .map((call) => call.args[0].input.versionToken),
    },
  ])(
    'with the replication of $resource as the page last read it',
    ({ path, store, refuse, savedTokens }) => {
      const LOADED = { ...REPLICATION, versionToken: 'v1' };

      beforeEach(() => {
        tablesMock.on(PutTableBucketReplicationCommand).resolves({});
        tablesMock.on(PutTableReplicationCommand).resolves({});
      });

      it('should send its version token', async () => {
        const response = await callRoute(routes(), path, 'PUT', { ...REPLICATION, loaded: LOADED });

        expect(response.status).toBe(204);
        expect(savedTokens()).toEqual(['v1']);
      });

      it.each([
        ['changed', awsError('ConflictException', 409)],
        ['deleted', awsError('NotFoundException', 404)],
      ])('should refuse a configuration that was %s since', async (_label, refusal) => {
        refuse(refusal);

        const response = await callRoute(routes(), path, 'PUT', { ...REPLICATION, loaded: LOADED });

        expect(response).toMatchObject({
          status: 409,
          body: { error: { code: 'ChangedSinceOpened' } },
        });
      });

      it('should refuse a new configuration when one was added since', async () => {
        store();

        const response = await callRoute(routes(), path, 'PUT', { ...REPLICATION, loaded: null });

        expect(response.status).toBe(409);
        expect(savedTokens()).toEqual([]);
      });
    },
  );

  it('should describe the replication of a table with the status of each destination', async () => {
    tablesMock.on(GetTableReplicationCommand).rejects(awsError('NotFoundException', 404));
    tablesMock.on(GetTableReplicationStatusCommand).resolves({
      sourceTableArn: TABLE_ARN,
      destinations: [{ replicationStatus: 'pending', destinationTableBucketArn: DESTINATION_ARN }],
    });

    const response = await callRoute(routes(), `${TABLE_PATH}/replication`);

    expect(response.body).toEqual({
      replication: {
        configuration: null,
        destinations: [
          {
            bucketArn: DESTINATION_ARN,
            tableArn: null,
            status: 'pending',
            lastReplicated: null,
            failureMessage: null,
          },
        ],
      },
    });
  });

  it('should delete the replication of a table with its current version token', async () => {
    tablesMock.on(GetTableReplicationCommand).resolves({ versionToken: 'v2' });
    tablesMock.on(DeleteTableReplicationCommand).resolves({});

    const response = await callRoute(routes(), `${TABLE_PATH}/replication`, 'DELETE');

    expect(response.status).toBe(204);
    expect(tablesMock.commandCalls(DeleteTableReplicationCommand)[0]?.args[0].input).toEqual({
      tableArn: TABLE_ARN,
      versionToken: 'v2',
    });
  });

  it('should turn request metrics on with a put and off with a delete', async () => {
    tablesMock.on(PutTableBucketMetricsConfigurationCommand).resolves({});
    tablesMock.on(DeleteTableBucketMetricsConfigurationCommand).resolves({});
    const path = '/table-buckets/demo/request-metrics';

    await callRoute(routes(), path, 'PUT', { isEnabled: true });
    await callRoute(routes(), path, 'PUT', { isEnabled: false });

    expect(tablesMock.commandCalls(PutTableBucketMetricsConfigurationCommand)).toHaveLength(1);
    expect(tablesMock.commandCalls(DeleteTableBucketMetricsConfigurationCommand)).toHaveLength(1);
  });

  it('should read logging that is off', async () => {
    tablesMock.on(GetTableBucketLoggingCommand).resolves({ tableBucketLoggingStatus: {} });

    const response = await callRoute(routes(), '/table-buckets/demo/logging');

    expect(response.body).toEqual({ logging: null });
  });

  it('should change the default storage class', async () => {
    tablesMock.on(PutTableBucketStorageClassCommand).resolves({});

    await callRoute(routes(), '/table-buckets/demo/storage-class', 'PUT', {
      storageClass: 'INTELLIGENT_TIERING',
    });

    expect(tablesMock.commandCalls(PutTableBucketStorageClassCommand)[0]?.args[0].input).toEqual({
      tableBucketARN: BUCKET_ARN,
      storageClassConfiguration: { storageClass: 'INTELLIGENT_TIERING' },
    });
  });
});
