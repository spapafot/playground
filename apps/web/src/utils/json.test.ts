import { describe, expect, it } from 'vitest';

import { findRepeatedKey, indentJson, isSameJson } from './json';

describe('findRepeatedKey', () => {
  it.each([
    ['{"a":{"b":1,"c":2,"b" : 3}}', 'b'],
    ['{"a":1,"x":{"a":1},"list":[{"a":1},{"a":"b"}],"a":2}', 'a'],
    ['{"\\u0061":1,"a":2}', 'a'],
    ['{"":1,"":2}', ''],
  ])('should name the key that %s has twice', (text, key) => {
    expect(findRepeatedKey(text)).toBe(key);
  });

  it.each([
    '{"a":{"a":{"a":1}},"b":[{"a":1},{"a":1}]}',
    '{"a":"\\"a\\":{","b":"a","c":["a","a"]}',
    '["a","a"]',
    '"a"',
  ])('should find none in %s', (text) => {
    expect(findRepeatedKey(text)).toBeNull();
  });
});

describe('indentJson', () => {
  it('should return text with a repeated key as it is, since parsing drops one of them', () => {
    expect(indentJson('{"a":1,"a":2}')).toBe('{"a":1,"a":2}');
  });

  it('should keep every digit of a number that a double cannot hold', () => {
    expect(indentJson('{"maximum":9223372036854775807,"rate":[0.12345678901234567891]}')).toBe(
      '{\n  "maximum": 9223372036854775807,\n  "rate": [\n    0.12345678901234567891\n  ]\n}',
    );
  });

  it('should indent as far as the caller asks', () => {
    expect(indentJson('{"a":1}', 4)).toBe('{\n    "a": 1\n}');
  });

  it('should return text that is not JSON as it is', () => {
    expect(indentJson('{not JSON')).toBe('{not JSON');
  });
});

describe('isSameJson', () => {
  it('should ignore the layout and the order of the keys', () => {
    expect(isSameJson('{"a":1,"b":[1,2]}', '{\n  "b": [1, 2],\n  "a": 1\n}')).toBe(true);
  });

  it('should see a changed value and a changed order of a list', () => {
    expect(isSameJson('{"a":1}', '{"a":2}')).toBe(false);
    expect(isSameJson('[1,2]', '[2,1]')).toBe(false);
    expect(isSameJson('{"id":12345678901234567890}', '{"id":12345678901234567891}')).toBe(false);
  });

  it('should compare text with a repeated key as it is', () => {
    expect(isSameJson('{"a":1,"a":2}', '{"a":2}')).toBe(false);
    expect(isSameJson('{"a":1,"a":2}', '{"a":3,"a":2}')).toBe(false);
    expect(isSameJson('{"a":1,"a":2}', '{"a":1,"a":2}')).toBe(true);
  });

  it('should compare text that is not JSON as it is', () => {
    expect(isSameJson('not JSON', 'not JSON')).toBe(true);
    expect(isSameJson('not JSON', '{}')).toBe(false);
  });
});
