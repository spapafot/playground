import { describe, expect, it } from 'vitest';

import { isSelectStatement, selectAllStatement, tableNameOfStatement } from './partiql-statement';

describe('tableNameOfStatement', () => {
  it.each([
    ['a quoted name', 'SELECT * FROM "orders-2026"', 'orders-2026'],
    ['a plain name', 'select pk from orders where pk = 1', 'orders'],
    ['an index of a table', 'SELECT * FROM "orders"."by-status"', 'orders'],
    ['a quote inside a name', 'SELECT * FROM "odd""name"', 'odd"name'],
    ['a DELETE statement', 'DELETE FROM "orders" WHERE pk = \'a\'', 'orders'],
  ])('should read %s', (_case, statement, tableName) => {
    // Act
    const name = tableNameOfStatement(statement);

    // Assert
    expect(name).toBe(tableName);
  });

  it('should return null for a statement without FROM', () => {
    // Act
    const name = tableNameOfStatement("INSERT INTO \"orders\" VALUE {'pk': 'a'}");

    // Assert
    expect(name).toBeNull();
  });
});

describe('isSelectStatement', () => {
  it('should recognise SELECT in any case after leading spaces', () => {
    // Act
    const results = [
      isSelectStatement('  select * from t'),
      isSelectStatement('UPDATE t SET a = 1'),
    ];

    // Assert
    expect(results).toEqual([true, false]);
  });
});

describe('selectAllStatement', () => {
  it('should quote the table name and double the quotes inside it', () => {
    // Act
    const statement = selectAllStatement('odd"name');

    // Assert
    expect(statement).toBe('SELECT * FROM "odd""name"');
  });
});
