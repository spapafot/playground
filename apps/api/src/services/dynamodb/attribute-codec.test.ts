import { describe, expect, it } from 'vitest';
import {
  attributeValueSchema,
  fromSdkItem,
  fromSdkValue,
  itemSchema,
  toSdkItem,
  toSdkValue,
  type WireItem,
} from './attribute-codec.js';

const EVERY_TYPE_ITEM: WireItem = {
  text: { S: 'hello' },
  emptyText: { S: '' },
  number: { N: '12345678901234567890.123456789' },
  binary: { B: 'AAEC/w==' },
  flag: { BOOL: false },
  nothing: { NULL: true },
  strings: { SS: ['a', 'b'] },
  numbers: { NS: ['1', '2.5', '-3e10'] },
  binaries: { BS: ['AQ==', 'AgM='] },
  list: { L: [{ S: 'x' }, { N: '1' }, { M: { inner: { BOOL: true } } }] },
  map: { M: { nested: { L: [{ NULL: true }, { BS: ['AQ=='] }] }, label: { S: 'b' } } },
};

describe('attribute codec', () => {
  it('should round trip an item with every attribute type unchanged', () => {
    // Act
    const roundTripped = fromSdkItem(toSdkItem(EVERY_TYPE_ITEM));

    // Assert
    expect(roundTripped).toEqual(EVERY_TYPE_ITEM);
  });

  it('should decode binary values to bytes for the SDK', () => {
    // Act
    const sdkValue = toSdkValue({ B: 'AAEC/w==' });
    const sdkSet = toSdkValue({ BS: ['AQ==', 'AgM='] });

    // Assert
    expect(sdkValue).toEqual({ B: new Uint8Array([0, 1, 2, 255]) });
    expect(sdkSet).toEqual({ BS: [new Uint8Array([1]), new Uint8Array([2, 3])] });
  });

  it('should keep the number text as is so no precision is lost', () => {
    // Act
    const wireValue = fromSdkValue({ N: '0.1000000000000000000000000000000000001' });

    // Assert
    expect(wireValue).toEqual({ N: '0.1000000000000000000000000000000000001' });
  });

  it('should keep sets as sets instead of turning them into lists', () => {
    // Act
    const wireItem = fromSdkItem({ tags: { SS: ['red', 'blue'] }, ids: { NS: ['1'] } });

    // Assert
    expect(wireItem).toEqual({ tags: { SS: ['red', 'blue'] }, ids: { NS: ['1'] } });
  });
});

describe('attributeValueSchema', () => {
  it('should accept every attribute type, including nested lists and maps', () => {
    // Act
    const result = itemSchema.safeParse(EVERY_TYPE_ITEM);

    // Assert
    expect(result.success).toBe(true);
  });

  it.each([
    ['a number that is not numeric', { N: 'abc' }],
    ['binary text that is not base64', { B: 'not base64!' }],
    ['an empty string set', { SS: [] }],
    ['a value with two types', { S: 'a', N: '1' }],
    ['an unknown type', { X: 'a' }],
    ['NULL set to false', { NULL: false }],
    ['a nested list holding an invalid value', { L: [{ N: 'one' }] }],
  ])('should reject %s', (_description, value) => {
    // Act
    const result = attributeValueSchema.safeParse(value);

    // Assert
    expect(result.success).toBe(false);
  });
});
