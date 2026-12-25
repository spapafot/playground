import { describe, expect, it } from 'vitest';

import { validateIpRange } from './ip-range';

describe('validateIpRange', () => {
  it.each(['192.0.2.0/24', '10.0.0.1/32', '0.0.0.0/0', '2001:db8::/32', '::1/128'])(
    'should take %s',
    (range) => {
      expect(validateIpRange(range, [])).toBeUndefined();
    },
  );

  it.each([
    '',
    'everywhere',
    '192.0.2.1',
    '192.0.2.0/33',
    '192.0.2/24',
    '256.0.0.0/8',
    '2001:db8::/129',
    '2001:db8/32',
    '192.0.2.0/24/1',
  ])('should refuse "%s"', (range) => {
    expect(validateIpRange(range, [])).toMatch(/CIDR notation/);
  });

  it('should refuse a range that is already in the list', () => {
    expect(validateIpRange('192.0.2.0/24 ', ['192.0.2.0/24'])).toMatch(/already in the list/);
  });
});
