import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  createTable,
  dropTables,
  getTable,
  sendDynamodb,
  waitFor,
  waitForTableActive,
} from '../dynamodb-live-helpers.js';
import type { WireItem } from '../attribute-codec.js';

const EMBEDDINGS: Record<string, number[]> = {
  east: [1, 0, 0],
  north: [0, 1, 0],
  'east-north-east': [0.9, 0.1, 0],
};

describeLive('DynamoDB indexes against the live emulator', () => {
  const tableName = uniqueName('lc-ddb-idx');
  // Vector indexes need an on-demand table
  const vectorTableName = `${tableName}-vec`;

  beforeAll(async () => {
    await createTable({
      name: tableName,
      partitionKey: { name: 'pk', type: 'S' },
      billingMode: 'PROVISIONED',
      readCapacity: 2,
      writeCapacity: 2,
    });
    await createTable({ name: vectorTableName, partitionKey: { name: 'pk', type: 'S' } });
  });

  afterAll(async () => {
    await dropTables([tableName, vectorTableName]);
  });

  it('should add a global index with the table capacity, query it, then delete it', async () => {
    // Arrange
    await sendDynamodb(`/tables/${tableName}/items`, 'PUT', {
      item: { pk: { S: 'order-1' }, status: { S: 'shipped' } },
      mode: 'create',
    });

    // Act
    const created = await sendDynamodb(`/tables/${tableName}/indexes`, 'POST', {
      name: 'by-status',
      partitionKey: { name: 'status', type: 'S' },
      projectionType: 'KEYS_ONLY',
    });
    const table = await waitForTableActive(tableName);
    const query = await sendDynamodb<{ items: WireItem[] }>(`/tables/${tableName}/query`, 'POST', {
      indexName: 'by-status',
      partitionKeyValue: 'shipped',
    });
    const deleted = await sendDynamodb(`/tables/${tableName}/indexes/by-status`, 'DELETE');
    const afterDelete = await waitForTableActive(tableName);

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(table.indexes[0]).toMatchObject({
      name: 'by-status',
      kind: 'GSI',
      projectionType: 'KEYS_ONLY',
      readCapacity: 2,
      writeCapacity: 2,
    });
    expect(query.status, JSON.stringify(query.body)).toBe(200);
    expect(query.body.items).toEqual([{ pk: { S: 'order-1' }, status: { S: 'shipped' } }]);
    expect(deleted.status, JSON.stringify(deleted.body)).toBe(204);
    expect(afterDelete.indexes).toEqual([]);
  });

  it('should add a vector index and return the nearest items first', async () => {
    // Arrange
    for (const [pk, vector] of Object.entries(EMBEDDINGS)) {
      const put = await sendDynamodb(`/tables/${vectorTableName}/items`, 'PUT', {
        item: { pk: { S: pk }, embedding: { L: vector.map((value) => ({ N: String(value) })) } },
        mode: 'create',
      });
      expect(put.status, JSON.stringify(put.body)).toBe(204);
    }

    // Act
    const created = await sendDynamodb(`/tables/${vectorTableName}/vector-indexes`, 'POST', {
      name: 'by-embedding',
      vectorAttribute: 'embedding',
      dimensions: 3,
      distanceFunction: 'COSINE',
      projectionType: 'KEYS_ONLY',
    });
    const table = await waitFor(
      () => getTable(vectorTableName),
      (current) =>
        current.status === 'ACTIVE' &&
        current.vectorIndexes.some(
          (index) => index.name === 'by-embedding' && index.status === 'ACTIVE',
        ),
    );
    const search = await sendDynamodb<{ results: { item: WireItem; score: number | null }[] }>(
      `/tables/${vectorTableName}/vector-search`,
      'POST',
      { indexName: 'by-embedding', vector: [1, 0, 0], topK: 2 },
    );
    const wrongSize = await sendDynamodb<{ error: { message: string } }>(
      `/tables/${vectorTableName}/vector-search`,
      'POST',
      { indexName: 'by-embedding', vector: [1, 0] },
    );

    // Assert
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(table.vectorIndexes[0]).toMatchObject({
      vectorAttribute: 'embedding',
      dimensions: 3,
      distanceFunction: 'COSINE',
      projectionType: 'KEYS_ONLY',
    });
    expect(search.status, JSON.stringify(search.body)).toBe(200);
    expect(search.body.results.map((result) => result.item.pk)).toEqual([
      { S: 'east' },
      { S: 'east-north-east' },
    ]);
    expect(wrongSize.status, JSON.stringify(wrongSize.body)).toBe(400);
    expect(wrongSize.body.error.message).toMatch(/dimension/i);
  });

  it('should refuse a vector index on a provisioned table with a readable reason', async () => {
    // Act
    const response = await sendDynamodb<{ error: { message: string } }>(
      `/tables/${tableName}/vector-indexes`,
      'POST',
      {
        name: 'by-embedding',
        vectorAttribute: 'embedding',
        dimensions: 3,
        distanceFunction: 'COSINE',
      },
    );

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error.message).toContain('PAY_PER_REQUEST');
  });
});
