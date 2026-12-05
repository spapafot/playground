import { describe, expect, it } from 'vitest';

import type { Item } from '../dynamodb-types';
import { buildItemColumns, formatCellValue, MAX_CELL_TEXT_LENGTH } from './item-display';
import type { KeySchema } from './item-keys';

const TABLE_KEYS: KeySchema = {
  partitionKey: { name: 'pk', type: 'S' },
  sortKey: { name: 'sk', type: 'N' },
};

describe('formatCellValue', () => {
  it('should show scalars as text and booleans and null as words', () => {
    // Act
    const values = [
      formatCellValue({ S: 'hello' }),
      formatCellValue({ N: '12.5' }),
      formatCellValue({ B: 'AQI=' }),
      formatCellValue({ BOOL: false }),
      formatCellValue({ NULL: true }),
      formatCellValue(undefined),
    ];

    // Assert
    expect(values).toEqual(['hello', '12.5', 'AQI=', 'false', 'null', '']);
  });

  it('should show sets, lists and maps as compact DynamoDB JSON', () => {
    // Act
    const text = formatCellValue({ M: { a: { SS: ['x'] } } });

    // Assert
    expect(text).toBe('{"M":{"a":{"SS":["x"]}}}');
  });

  it('should cut long values with an ellipsis', () => {
    // Arrange
    const longList = { L: Array.from({ length: 50 }, (_value, index) => ({ N: String(index) })) };

    // Act
    const text = formatCellValue(longList);

    // Assert
    expect(text).toHaveLength(MAX_CELL_TEXT_LENGTH);
    expect(text.endsWith('...')).toBe(true);
  });
});

describe('buildItemColumns', () => {
  it('should put the keys first and the other attributes in alphabetical order', () => {
    // Arrange
    const items: Item[] = [
      { pk: { S: 'a' }, sk: { N: '1' }, zeta: { S: 'z' } },
      { pk: { S: 'b' }, sk: { N: '2' }, alpha: { S: 'a' }, Beta: { S: 'b' } },
    ];

    // Act
    const columns = buildItemColumns(items, [TABLE_KEYS]);

    // Assert
    expect(columns.map((column) => column.attributeName)).toEqual([
      'pk',
      'sk',
      'alpha',
      'Beta',
      'zeta',
    ]);
    expect(columns[0]?.keyAttribute).toEqual({ name: 'pk', type: 'S' });
    expect(columns[2]?.keyAttribute).toBeNull();
  });

  it('should lead with the index keys, then the table keys, without repeating them', () => {
    // Arrange
    const indexKeys: KeySchema = { partitionKey: { name: 'color', type: 'S' }, sortKey: null };

    // Act
    const columns = buildItemColumns([], [indexKeys, TABLE_KEYS]);

    // Assert
    expect(columns.map((column) => column.attributeName)).toEqual(['color', 'pk', 'sk']);
  });
});
