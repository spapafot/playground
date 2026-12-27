import { describe, expect, it } from 'vitest';

import { comparableJson, formatJsonText, numberError } from './exact-json';

describe('exact JSON', () => {
  it('should lay out a text without a change to its numbers', () => {
    expect(formatJsonText('{"id":12345678901234567890,"price":1.10,"note":"\\u03b1"}')).toBe(
      '{\n  "id": 12345678901234567890,\n  "price": 1.10,\n  "note": "α"\n}',
    );
    expect(formatJsonText('not JSON')).toBe('not JSON');
  });

  it('should compare texts by what they hold', () => {
    const text = '{"b":[1,{"d":1,"c":2}],"a":12345678901234567890}';
    expect(comparableJson('{ "a": 12345678901234567890, "b": [1, {"c": 2, "d": 1}] }')).toBe(
      comparableJson(text),
    );
    expect(comparableJson(text.replace('7890', '7891'))).not.toBe(comparableJson(text));
  });

  it.each([
    '18446744073709551615',
    '-9223372036854775808',
    '1.50e3',
    '100000000000000000000',
    '-0',
  ])('should accept %s, which the service keeps', (number) => {
    expect(numberError(`{"n":[${number}]}`)).toBeNull();
  });

  it.each(['18446744073709551617', '-9223372036854775809', '0.12345678901234567890', '1e400'])(
    'should refuse %s, which the service would change',
    (number) => {
      expect(numberError(`{"n":[${number}]}`)).toContain(`every digit of ${number}.`);
    },
  );
});
