import { describe, expect, it } from 'vitest';

import type { Item } from '../dynamodb-types';
import type { KeySchema } from '../explore/item-keys';
import {
  createAttributeRow,
  createKeyRows,
  itemToRows,
  rowsToItem,
  validateItemKeys,
  validateRows,
  type AttributeRow,
} from './item-form-model';

const KEY_SCHEMA: KeySchema = {
  partitionKey: { name: 'pk', type: 'S' },
  sortKey: { name: 'sk', type: 'N' },
};

function withValue(row: AttributeRow, name: string, value: string): AttributeRow {
  return { ...row, name, value };
}

describe('item form model', () => {
  describe('itemToRows and rowsToItem', () => {
    it('should put the key rows first and round-trip every attribute type', () => {
      // Arrange
      const item: Item = {
        colors: { SS: ['red', 'blue'] },
        sk: { N: '10' },
        active: { BOOL: true },
        pk: { S: 'user#1' },
        nothing: { NULL: true },
        scores: { NS: ['1', '2.5'] },
        blobs: { BS: ['AQ=='] },
        data: { B: 'AAE=' },
        list: { L: [{ S: 'x' }] },
        map: { M: { a: { N: '1' } } },
      };

      // Act
      const rows = itemToRows(item, KEY_SCHEMA);
      const rebuilt = rowsToItem(rows);

      // Assert
      expect(rows.map((row) => [row.name, row.keyRole])).toEqual([
        ['pk', 'partition'],
        ['sk', 'sort'],
        ['colors', null],
        ['active', null],
        ['nothing', null],
        ['scores', null],
        ['blobs', null],
        ['data', null],
        ['list', null],
        ['map', null],
      ]);
      expect(rows.find((row) => row.name === 'colors')?.value).toBe('red\nblue');
      expect(rebuilt).toEqual(item);
    });

    it('should leave out rows without a name', () => {
      // Arrange
      const rows = [...createKeyRows(KEY_SCHEMA), createAttributeRow('S')];

      // Act
      const item = rowsToItem(rows);

      // Assert
      expect(Object.keys(item)).toEqual(['pk', 'sk']);
    });

    it('should read one set value per line and skip blank lines', () => {
      // Arrange
      const row = withValue(createAttributeRow('NS'), 'scores', ' 1 \n\n2.5\r\n');

      // Act
      const item = rowsToItem([row]);

      // Assert
      expect(item).toEqual({ scores: { NS: ['1', '2.5'] } });
    });
  });

  describe('validateRows', () => {
    it('should accept complete rows', () => {
      // Arrange
      const [partitionRow, sortRow] = createKeyRows(KEY_SCHEMA);
      const rows = [
        { ...partitionRow!, value: 'user#1' },
        { ...sortRow!, value: '10' },
        withValue(createAttributeRow('BOOL'), 'active', 'true'),
      ];

      // Act
      const errors = validateRows(rows);

      // Assert
      expect(errors).toEqual({});
    });

    it('should require key values, numeric numbers and unique names', () => {
      // Arrange
      const [partitionRow, sortRow] = createKeyRows(KEY_SCHEMA);
      const sortKeyRow = { ...sortRow!, value: 'ten' };
      const firstRow = withValue(createAttributeRow('S'), 'color', 'red');
      const repeatedRow = withValue(createAttributeRow('S'), 'color', 'blue');

      // Act
      const errors = validateRows([partitionRow!, sortKeyRow, firstRow, repeatedRow]);

      // Assert
      expect(errors[partitionRow!.id]?.value).toBe('Enter a value for this key attribute.');
      expect(errors[sortKeyRow.id]?.value).toBe('Enter a number.');
      expect(errors[firstRow.id]).toBeUndefined();
      expect(errors[repeatedRow.id]?.name).toBe('Attribute names must be unique.');
    });

    it('should reject invalid base64, empty sets and repeated set values', () => {
      // Arrange
      const binaryRow = withValue(createAttributeRow('B'), 'data', 'not base64!');
      const emptySetRow = withValue(createAttributeRow('SS'), 'colors', '\n');
      const repeatedSetRow = withValue(createAttributeRow('SS'), 'sizes', 'S\nS');
      const unnamedRow = createAttributeRow('S');

      // Act
      const errors = validateRows([binaryRow, emptySetRow, repeatedSetRow, unnamedRow]);

      // Assert
      expect(errors[binaryRow.id]?.value).toBe('Enter a base64-encoded value.');
      expect(errors[emptySetRow.id]?.value).toBe('Enter at least one value, one per line.');
      expect(errors[repeatedSetRow.id]?.value).toBe('Set values must be unique.');
      expect(errors[unnamedRow.id]?.name).toBe('Enter an attribute name.');
    });
  });

  describe('validateItemKeys', () => {
    it('should accept an item with both keys of the right type', () => {
      // Act
      const problem = validateItemKeys({ pk: { S: 'a' }, sk: { N: '1' } }, KEY_SCHEMA);

      // Assert
      expect(problem).toBeNull();
    });

    it('should name a missing, mistyped or empty key attribute', () => {
      // Act
      const missing = validateItemKeys({ pk: { S: 'a' } }, KEY_SCHEMA);
      const mistyped = validateItemKeys({ pk: { S: 'a' }, sk: { S: '1' } }, KEY_SCHEMA);
      const empty = validateItemKeys({ pk: { S: '' }, sk: { N: '1' } }, KEY_SCHEMA);

      // Assert
      expect(missing).toBe('The item needs the key attribute "sk".');
      expect(mistyped).toBe('The key attribute "sk" must be of type N.');
      expect(empty).toBe('The key attribute "pk" can\'t be empty.');
    });
  });
});
