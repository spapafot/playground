import { describe, expect, it } from 'vitest';

import type { Item } from '../dynamodb-types';
import {
  formatItemJson,
  itemToPlain,
  parseDynamoDbJson,
  parseItemJson,
  parsePlainJson,
  plainToItem,
} from './item-json';

const KEY_TYPES = { pk: 'S', sk: 'N' } as const;

const EVERY_TYPE_ITEM: Item = {
  pk: { S: 'user#1' },
  sk: { N: '10' },
  text: { S: 'hello' },
  count: { N: '42' },
  data: { B: 'AAEC/w==' },
  active: { BOOL: true },
  nothing: { NULL: true },
  colors: { SS: ['red', 'blue'] },
  scores: { NS: ['1', '2.5'] },
  blobs: { BS: ['AQ==', 'AgM='] },
  list: { L: [{ S: 'x' }, { N: '1' }, { M: { inner: { BOOL: false } } }] },
  map: { M: { a: { S: 'b' }, nested: { L: [{ NULL: true }] } } },
};

describe('itemToPlain', () => {
  it('should turn every DynamoDB type into its plain JSON form', () => {
    // Act
    const plain = itemToPlain(EVERY_TYPE_ITEM);

    // Assert
    expect(plain).toEqual({
      pk: 'user#1',
      sk: 10,
      text: 'hello',
      count: 42,
      data: 'AAEC/w==',
      active: true,
      nothing: null,
      colors: ['red', 'blue'],
      scores: [1, 2.5],
      blobs: ['AQ==', 'AgM='],
      list: ['x', 1, { inner: false }],
      map: { a: 'b', nested: [null] },
    });
  });

  it('should keep a number as text when a JSON number would lose digits', () => {
    // Arrange
    const item: Item = {
      big: { N: '12345678901234567890.123456789' },
      padded: { N: '1.50' },
      exact: { N: '-3.25' },
    };

    // Act
    const plain = itemToPlain(item);

    // Assert
    expect(plain).toEqual({ big: '12345678901234567890.123456789', padded: '1.50', exact: -3.25 });
  });
});

describe('plainToItem', () => {
  it('should type numbers as N, strings as S, arrays as L, objects as M and null as NULL', () => {
    // Arrange
    const plain = {
      name: 'Ana',
      age: 30,
      tags: ['a', 2],
      address: { city: 'Athens' },
      gone: null,
      ok: false,
    };

    // Act
    const item = plainToItem(plain, {});

    // Assert
    expect(item).toEqual({
      name: { S: 'Ana' },
      age: { N: '30' },
      tags: { L: [{ S: 'a' }, { N: '2' }] },
      address: { M: { city: { S: 'Athens' } } },
      gone: { NULL: true },
      ok: { BOOL: false },
    });
  });

  it('should give key attributes the key type of the table', () => {
    // Arrange
    const plain = { pk: 7, sk: '10', id: 'AQI=' };

    // Act
    const item = plainToItem(plain, { pk: 'S', sk: 'N', id: 'B' });

    // Assert
    expect(item).toEqual({ pk: { S: '7' }, sk: { N: '10' }, id: { B: 'AQI=' } });
  });
});

describe('parseDynamoDbJson', () => {
  it('should accept an item with every attribute type and return it unchanged', () => {
    // Act
    const result = parseDynamoDbJson(JSON.stringify(EVERY_TYPE_ITEM));

    // Assert
    expect(result).toEqual({ ok: true, value: EVERY_TYPE_ITEM });
  });

  it('should report invalid JSON syntax', () => {
    // Act
    const result = parseDynamoDbJson('{"pk": ');

    // Assert
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/^Invalid JSON: /);
  });

  it('should reject a top-level value that is not an object', () => {
    // Act
    const result = parseDynamoDbJson('[1, 2]');

    // Assert
    expect(result).toEqual({
      ok: false,
      error: 'The item must be a JSON object with one entry per attribute.',
    });
  });

  it('should name the path of an invalid nested value', () => {
    // Arrange
    const text = JSON.stringify({ map: { M: { list: { L: [{ N: 'abc' }] } } } });

    // Act
    const result = parseDynamoDbJson(text);

    // Assert
    expect(result).toEqual({
      ok: false,
      error: 'map.list[0]: N must be a number written as a string, such as "42".',
    });
  });

  it('should reject empty sets and sets with duplicates', () => {
    // Act
    const emptySet = parseDynamoDbJson('{"colors": {"SS": []}}');
    const duplicates = parseDynamoDbJson('{"scores": {"NS": ["1", "1"]}}');

    // Assert
    expect(emptySet).toEqual({ ok: false, error: "colors: a set can't be empty." });
    expect(duplicates).toEqual({
      ok: false,
      error: "scores: a set can't contain duplicate values.",
    });
  });

  it('should reject a value with an unknown or second type key', () => {
    // Act
    const result = parseDynamoDbJson('{"a": {"S": "x", "N": "1"}}');

    // Assert
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/^a: expected exactly one of the type keys/);
  });
});

describe('parsePlainJson and formatItemJson', () => {
  it('should round-trip an item without sets through plain JSON', () => {
    // Arrange
    const item: Item = {
      pk: { S: 'user#1' },
      sk: { N: '10' },
      list: { L: [{ S: 'x' }, { M: { inner: { BOOL: false } } }] },
    };
    const plainText = formatItemJson(item, false);

    // Act
    const result = parsePlainJson(plainText, KEY_TYPES);

    // Assert
    expect(result).toEqual({ ok: true, value: item });
  });

  it('should format DynamoDB JSON with two-space indentation', () => {
    // Act
    const text = formatItemJson({ pk: { S: '' } }, true);

    // Assert
    expect(text).toBe('{\n  "pk": {\n    "S": ""\n  }\n}');
  });

  it('should parse the editor text in the form the toggle shows', () => {
    // Act
    const typed = parseItemJson('{"pk": {"S": "a"}}', true, KEY_TYPES);
    const plain = parseItemJson('{"pk": "a"}', false, KEY_TYPES);

    // Assert
    expect(typed).toEqual({ ok: true, value: { pk: { S: 'a' } } });
    expect(plain).toEqual({ ok: true, value: { pk: { S: 'a' } } });
  });
});
