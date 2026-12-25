import { describe, expect, it } from 'vitest';

import { isSameJson } from './json';

describe('isSameJson', () => {
  it('should ignore the layout and the order of the keys', () => {
    expect(isSameJson('{"a":1,"b":[1,2]}', '{\n  "b": [1, 2],\n  "a": 1\n}')).toBe(true);
  });

  it('should see a changed value and a changed order of a list', () => {
    expect(isSameJson('{"a":1}', '{"a":2}')).toBe(false);
    expect(isSameJson('[1,2]', '[2,1]')).toBe(false);
  });

  it('should compare text that is not JSON as it is', () => {
    expect(isSameJson('not JSON', 'not JSON')).toBe(true);
    expect(isSameJson('not JSON', '{}')).toBe(false);
  });
});
