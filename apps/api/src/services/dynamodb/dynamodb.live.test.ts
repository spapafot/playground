import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { WireItem } from './attribute-codec.js';
import type { ItemPage } from './items/items-service.js';
import type { TableDetail } from './tables/tables-service.js';

const ACTIVE_POLL_INTERVAL_MS = 500;
const ACTIVE_TIMEOUT_MS = 20_000;
const PAGE_ITEM_COUNT = 5;

const EVERY_TYPE_ITEM: WireItem = {
  pk: { S: 'types' },
  sk: { N: '0' },
  text: { S: 'hello' },
  number: { N: '12345678901234567890.123456789' },
  binary: { B: 'AAEC/w==' },
  flag: { BOOL: true },
  nothing: { NULL: true },
  strings: { SS: ['a', 'b'] },
  numbers: { NS: ['1', '2.5'] },
  binaries: { BS: ['AQ==', 'AgM='] },
  list: { L: [{ S: 'x' }, { N: '1' }, { M: { inner: { BOOL: false } } }] },
  map: { M: { nested: { L: [{ NULL: true }] }, label: { S: 'b' } } },
};

/** Sorts set members, since DynamoDB does not keep their order. */
function normalizeSets(item: WireItem): WireItem {
  return Object.fromEntries(
    Object.entries(item).map(([name, value]) => {
      if ('SS' in value) return [name, { SS: [...value.SS].sort() }];
      if ('NS' in value) return [name, { NS: [...value.NS].sort() }];
      if ('BS' in value) return [name, { BS: [...value.BS].sort() }];
      return [name, value];
    }),
  );
}

describeLive('DynamoDB routes against the live emulator', () => {
  const app = liveApp();
  const tableName = uniqueName('lc-ddb');
  const tablePath = `/api/dynamodb/tables/${tableName}`;

  function sendJson(method: string, path: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function getTable(): Promise<TableDetail> {
    const response = await app.request(tablePath);
    expect(response.status).toBe(200);
    return ((await response.json()) as { table: TableDetail }).table;
  }

  async function waitForActive(): Promise<TableDetail> {
    const deadline = Date.now() + ACTIVE_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const table = await getTable();
      if (table.status === 'ACTIVE') return table;
      await new Promise((resolve) => setTimeout(resolve, ACTIVE_POLL_INTERVAL_MS));
    }
    throw new Error(`Table ${tableName} did not become ACTIVE.`);
  }

  async function scan(body: object): Promise<ItemPage> {
    const response = await sendJson('POST', `${tablePath}/scan`, body);
    expect(response.status).toBe(200);
    return (await response.json()) as ItemPage;
  }

  beforeAll(async () => {
    const response = await sendJson('POST', '/api/dynamodb/tables', {
      name: tableName,
      partitionKey: { name: 'pk', type: 'S' },
      sortKey: { name: 'sk', type: 'N' },
      tags: { owner: 'live-test' },
    });
    expect(response.status).toBe(201);
    await waitForActive();

    for (let index = 1; index <= PAGE_ITEM_COUNT; index += 1) {
      const put = await sendJson('PUT', `${tablePath}/items`, {
        item: {
          pk: { S: 'user#1' },
          sk: { N: String(index) },
          color: { S: index % 2 === 0 ? 'blue' : 'red' },
        },
        mode: 'create',
      });
      expect(put.status).toBe(204);
    }
  });

  afterAll(async () => {
    // A failed test can leave deletion protection on, which would block the clean-up
    await sendJson('PATCH', tablePath, { deletionProtection: false });
    await waitForActive().catch(() => undefined);
    await app.request(tablePath, { method: 'DELETE' });
  });

  it('should describe the new table with its keys, billing mode and creation tags', async () => {
    // Act
    const table = await getTable();

    // Assert
    expect(table).toMatchObject({
      name: tableName,
      partitionKey: { name: 'pk', type: 'S' },
      sortKey: { name: 'sk', type: 'N' },
      billingMode: 'PAY_PER_REQUEST',
      tableClass: 'STANDARD',
      encryption: { type: 'AWS_OWNED' },
      tags: { owner: 'live-test' },
    });
  });

  it('should list the new table', async () => {
    // Act
    const response = await app.request('/api/dynamodb/tables');

    // Assert
    const body = (await response.json()) as { tables: { name: string }[] };
    expect(body.tables.map((table) => table.name)).toContain(tableName);
  });

  it('should read back an item with every attribute type unchanged', async () => {
    // Arrange
    const put = await sendJson('PUT', `${tablePath}/items`, {
      item: EVERY_TYPE_ITEM,
      mode: 'create',
    });
    expect(put.status).toBe(204);

    // Act
    const response = await sendJson('POST', `${tablePath}/items/get`, {
      key: { pk: { S: 'types' }, sk: { N: '0' } },
    });

    // Assert
    expect(response.status).toBe(200);
    const { item } = (await response.json()) as { item: WireItem };
    expect(normalizeSets(item)).toEqual(normalizeSets(EVERY_TYPE_ITEM));
  });

  it('should answer 404 for an item that does not exist', async () => {
    // Act
    const response = await sendJson('POST', `${tablePath}/items/get`, {
      key: { pk: { S: 'nobody' }, sk: { N: '1' } },
    });

    // Assert
    expect(response.status).toBe(404);
  });

  it('should answer 409 when create mode hits an existing key and replace a missing one', async () => {
    // Act
    const create = await sendJson('PUT', `${tablePath}/items`, {
      item: { pk: { S: 'user#1' }, sk: { N: '1' } },
      mode: 'create',
    });
    const replace = await sendJson('PUT', `${tablePath}/items`, {
      item: { pk: { S: 'nobody' }, sk: { N: '1' } },
      mode: 'replace',
    });

    // Assert
    expect(create.status).toBe(409);
    expect(replace.status).toBe(409);
    expect(await create.json()).toMatchObject({
      error: { code: 'ConditionalCheckFailedException' },
    });
  });

  it('should scan with a filter', async () => {
    // Act
    const page = await scan({
      filters: [{ attributeName: 'color', condition: 'EQ', type: 'S', value: 'red' }],
    });

    // Assert
    expect(page.items.map((item) => item.sk)).toEqual(
      expect.arrayContaining([{ N: '1' }, { N: '3' }, { N: '5' }]),
    );
    expect(page.count).toBe(3);
  });

  it('should query a sort key range in descending order', async () => {
    // Act
    const response = await sendJson('POST', `${tablePath}/query`, {
      partitionKeyValue: 'user#1',
      sortKey: { condition: 'BETWEEN', value: '2', value2: '4' },
      scanIndexForward: false,
    });

    // Assert
    expect(response.status).toBe(200);
    const page = (await response.json()) as ItemPage;
    expect(page.items.map((item) => item.sk)).toEqual([{ N: '4' }, { N: '3' }, { N: '2' }]);
  });

  it('should page through a query two items at a time with nextToken', async () => {
    // Arrange
    const sortKeys: unknown[] = [];
    let nextToken: string | null | undefined;

    // Act
    do {
      const response = await sendJson('POST', `${tablePath}/query`, {
        partitionKeyValue: 'user#1',
        limit: 2,
        nextToken: nextToken ?? undefined,
      });
      const page = (await response.json()) as ItemPage;
      sortKeys.push(...page.items.map((item) => item.sk));
      nextToken = page.nextToken;
    } while (nextToken);

    // Assert
    expect(sortKeys).toEqual([1, 2, 3, 4, 5].map((index) => ({ N: String(index) })));
  });

  it('should count every item live', async () => {
    // Act
    const response = await sendJson('POST', `${tablePath}/item-count`);

    // Assert
    expect(await response.json()).toEqual({ count: PAGE_ITEM_COUNT + 1 });
  });

  it('should block deleting the table while deletion protection is on', async () => {
    // Arrange
    const protect = await sendJson('PATCH', tablePath, { deletionProtection: true });
    expect(protect.status).toBe(204);
    expect((await waitForActive()).deletionProtection).toBe(true);

    // Act
    const blockedDelete = await app.request(tablePath, { method: 'DELETE' });
    const unprotect = await sendJson('PATCH', tablePath, { deletionProtection: false });

    // Assert
    expect(blockedDelete.status).toBe(400);
    expect(unprotect.status).toBe(204);
    expect((await waitForActive()).deletionProtection).toBe(false);
  });

  it('should turn on Time to Live', async () => {
    // Act
    const response = await sendJson('PUT', `${tablePath}/ttl`, {
      enabled: true,
      attributeName: 'expiresAt',
    });

    // Assert
    expect(response.status).toBe(204);
    const { ttl } = await getTable();
    expect(['ENABLING', 'ENABLED']).toContain(ttl.status);
    expect(ttl.attributeName).toBe('expiresAt');
  });

  it('should replace the tags and show the result right after the request', async () => {
    // Act
    const first = await sendJson('PUT', `${tablePath}/tags`, { tags: { a: '1', b: '2' } });
    const second = await sendJson('PUT', `${tablePath}/tags`, { tags: { b: '3', c: '' } });

    // Assert
    expect(first.status).toBe(204);
    expect(second.status).toBe(204);
    expect((await getTable()).tags).toEqual({ b: '3', c: '' });
  });

  it('should delete items by key and report how many', async () => {
    // Act
    const response = await sendJson('POST', `${tablePath}/items/delete`, {
      keys: [
        { pk: { S: 'user#1' }, sk: { N: '1' } },
        { pk: { S: 'user#1' }, sk: { N: '2' } },
        { pk: { S: 'user#1' }, sk: { N: '2' } },
      ],
    });

    // Assert
    expect(await response.json()).toEqual({ deleted: 2 });
    const page = await scan({
      filters: [{ attributeName: 'pk', condition: 'EQ', type: 'S', value: 'user#1' }],
    });
    const remainingSortKeys = page.items
      .map((item) => (item.sk && 'N' in item.sk ? Number(item.sk.N) : NaN))
      .sort((first, second) => first - second);
    expect(remainingSortKeys).toEqual([3, 4, 5]);
  });

  it('should answer 404 for a table that does not exist', async () => {
    // Act
    const response = await app.request(`/api/dynamodb/tables/${uniqueName('lc-ddb-missing')}`);

    // Assert
    expect(response.status).toBe(404);
  });
});
