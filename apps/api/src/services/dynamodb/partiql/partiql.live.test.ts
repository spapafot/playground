import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import type { WireItem } from '../attribute-codec.js';
import { createTable, dropTables, sendDynamodb } from '../dynamodb-live-helpers.js';
import type { StatementResult } from './partiql-service.js';

describeLive('DynamoDB PartiQL editor against the live emulator', () => {
  const tableName = uniqueName('lc-ddb-pql');

  function run(statement: string, extra: Record<string, unknown> = {}) {
    return sendDynamodb<{ result: StatementResult; error?: { message: string } }>(
      '/partiql',
      'POST',
      { statement, ...extra },
    );
  }

  beforeAll(async () => {
    await createTable({ name: tableName, partitionKey: { name: 'pk', type: 'S' } });
  });

  afterAll(async () => {
    await dropTables([tableName]);
  });

  it('should insert, select with parameters, update and delete an item', async () => {
    // Act
    const inserted = await run(`INSERT INTO "${tableName}" VALUE {'pk': 'a', 'count': 1}`);
    const selected = await run(`SELECT * FROM "${tableName}" WHERE pk = ?`, {
      parameters: [{ S: 'a' }],
    });
    const updated = await run(
      `UPDATE "${tableName}" SET "count" = 2 WHERE pk = 'a' RETURNING ALL NEW *`,
    );
    const deleted = await run(`DELETE FROM "${tableName}" WHERE pk = 'a'`);
    const afterDelete = await run(`SELECT * FROM "${tableName}"`);

    // Assert
    expect(inserted.status, JSON.stringify(inserted.body)).toBe(200);
    expect(selected.body.result.items).toEqual<WireItem[]>([{ pk: { S: 'a' }, count: { N: '1' } }]);
    expect(updated.body.result.items).toEqual<WireItem[]>([{ pk: { S: 'a' }, count: { N: '2' } }]);
    expect(deleted.status).toBe(200);
    expect(afterDelete.body.result.items).toEqual([]);
  });

  it('should page through results with the next token', async () => {
    // Arrange
    for (const pk of ['p1', 'p2', 'p3']) {
      await run(`INSERT INTO "${tableName}" VALUE {'pk': '${pk}'}`);
    }

    // Act
    const first = await run(`SELECT * FROM "${tableName}"`, { limit: 2 });
    const second = await run(`SELECT * FROM "${tableName}"`, {
      limit: 2,
      nextToken: first.body.result.nextToken,
    });

    // Assert
    expect(first.body.result.items).toHaveLength(2);
    expect(first.body.result.nextToken).not.toBeNull();
    expect(second.body.result.items).toHaveLength(1);
  });

  it.each([
    ['a statement that is not well formed', 'SELEC * FROM nowhere', 400],
    ['a table that does not exist', 'SELECT * FROM "lc-ddb-pql-missing"', 404],
  ])('should explain %s', async (_case, statement, status) => {
    // Act
    const response = await run(statement);

    // Assert
    expect(response.status).toBe(status);
    expect(response.body.error?.message).toBeTruthy();
  });
});
