import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { putTextObject, removeBuckets, sendS3 } from '../../s3/s3-live-test.js';
import type { BulkOperation } from '../bulk-operations/bulk-operations-service.js';
import {
  createTable,
  dropTables,
  sendDynamodb,
  waitFor,
  waitForTableActive,
} from '../dynamodb-live-helpers.js';
import type { TableImport } from '../imports/imports-service.js';
import type { ItemPage } from '../items/items-service.js';
import type { TableExport } from './exports-service.js';

const ITEMS_JSON = '{"Item":{"pk":{"S":"x"},"n":{"N":"5"}}}\n{"Item":{"pk":{"S":"y"}}}\n';
const ITEMS_CSV = 'pk,n\nq,1\nr,2\n';

/** Exports to S3, imports from S3 and bulk put items share one bucket and one source table. */
describeLive('DynamoDB exports, imports and bulk put items against the live emulator', () => {
  const prefix = uniqueName('lc-ddb-io');
  const bucket = prefix;
  const sourceTable = `${prefix}-src`;
  const importedTable = `${prefix}-imported`;
  const csvTable = `${prefix}-csv`;

  async function scanKeys(tableName: string): Promise<string[]> {
    const response = await sendDynamodb<ItemPage>(`/tables/${tableName}/scan`, 'POST', {});
    return response.body.items
      .map((item) => ('S' in (item.pk ?? {}) ? (item.pk as { S: string }).S : ''))
      .sort();
  }

  beforeAll(async () => {
    const created = await sendS3('/buckets', 'POST', { name: bucket });
    expect(created.status).toBe(201);
    await putTextObject(bucket, 'json/items.json', ITEMS_JSON);
    await putTextObject(bucket, 'csv/items.csv', ITEMS_CSV);
    await createTable({ name: sourceTable, partitionKey: { name: 'pk', type: 'S' } });
    await sendDynamodb(`/tables/${sourceTable}/items`, 'PUT', {
      item: { pk: { S: 'source' } },
      mode: 'create',
    });
  });

  afterAll(async () => {
    await dropTables([sourceTable, importedTable, csvTable]);
    await removeBuckets([bucket]);
  });

  it('should explain that an export needs point-in-time recovery', async () => {
    // Act
    const response = await sendDynamodb<{ error: { message: string } }>('/exports', 'POST', {
      tableName: sourceTable,
      s3Bucket: bucket,
      format: 'DYNAMODB_JSON',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/point in time recovery/i);
  });

  it('should export the table to S3 once point-in-time recovery is on', async () => {
    // Arrange
    await sendDynamodb(`/tables/${sourceTable}/pitr`, 'PUT', { enabled: true });

    // Act
    const started = await sendDynamodb<{ export: TableExport }>('/exports', 'POST', {
      tableName: sourceTable,
      s3Bucket: bucket,
      s3Prefix: 'exports',
      format: 'DYNAMODB_JSON',
    });
    const finished = await waitFor(
      async () =>
        (
          await sendDynamodb<{ export: TableExport }>(
            `/exports/${encodeURIComponent(started.body.export.arn)}`,
          )
        ).body.export,
      (current) => current.status !== 'IN_PROGRESS',
    );
    const listed = await sendDynamodb<{ exports: TableExport[] }>('/exports');

    // Assert
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    expect(finished).toMatchObject({
      status: 'COMPLETED',
      tableName: sourceTable,
      s3Bucket: bucket,
      s3Prefix: 'exports',
      type: 'FULL_EXPORT',
    });
    expect(listed.body.exports.map((item) => item.arn)).toContain(started.body.export.arn);
  });

  it('should import DynamoDB JSON and CSV files into new tables', async () => {
    // Act
    const json = await sendDynamodb<{ import: TableImport }>('/imports', 'POST', {
      s3Bucket: bucket,
      s3KeyPrefix: 'json/',
      format: 'DYNAMODB_JSON',
      table: { name: importedTable, partitionKey: { name: 'pk', type: 'S' } },
    });
    const csv = await sendDynamodb<{ import: TableImport }>('/imports', 'POST', {
      s3Bucket: bucket,
      s3KeyPrefix: 'csv/',
      format: 'CSV',
      csvDelimiter: ',',
      table: { name: csvTable, partitionKey: { name: 'pk', type: 'S' } },
    });
    const finished = await Promise.all(
      [json, csv].map(({ body }) =>
        waitFor(
          async () =>
            (
              await sendDynamodb<{ import: TableImport }>(
                `/imports/${encodeURIComponent(body.import.arn)}`,
              )
            ).body.import,
          (current) => current.status !== 'IN_PROGRESS',
        ),
      ),
    );
    await waitForTableActive(importedTable);
    await waitForTableActive(csvTable);

    // Assert
    expect(json.status, JSON.stringify(json.body)).toBe(201);
    expect(finished.map((item) => [item.tableName, item.status])).toEqual([
      [importedTable, 'COMPLETED'],
      [csvTable, 'COMPLETED'],
    ]);
    expect(await scanKeys(importedTable)).toEqual(['x', 'y']);
    expect(await scanKeys(csvTable)).toEqual(['q', 'r']);
  });

  it('should refuse an import into a table name that is taken', async () => {
    // Act
    const response = await sendDynamodb<{ error: { message: string } }>('/imports', 'POST', {
      s3Bucket: bucket,
      s3KeyPrefix: 'json/',
      format: 'DYNAMODB_JSON',
      table: { name: sourceTable, partitionKey: { name: 'pk', type: 'S' } },
    });

    // Assert
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(`A table named ${sourceTable} already exists.`);
  });

  it('should bulk put the items of S3 files into an existing table', async () => {
    // Act
    const started = await sendDynamodb<{ operation: BulkOperation }>('/bulk-operations', 'POST', {
      tableName: sourceTable,
      inputBucket: bucket,
      inputPrefix: 'json/',
      inputFormat: 'DYNAMODB_JSON',
      outputBucket: bucket,
      outputPrefix: 'bulk-report/',
      outputTypes: ['ERROR'],
    });
    const finished = await waitFor(
      async () =>
        (
          await sendDynamodb<{ operation: BulkOperation }>(
            `/bulk-operations/${encodeURIComponent(started.body.operation.arn)}`,
          )
        ).body.operation,
      (current) => current.status !== 'IN_PROGRESS',
    );

    // Assert
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    expect(finished).toMatchObject({ status: 'COMPLETED', tableName: sourceTable });
    expect(await scanKeys(sourceTable)).toEqual(['source', 'x', 'y']);
  });
});
