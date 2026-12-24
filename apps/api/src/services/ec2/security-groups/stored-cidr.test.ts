import { describe, expect, it } from 'vitest';
import { toStoredCidr } from './stored-cidr.js';

describe('toStoredCidr', () => {
  it.each([
    ['10.50.0.7/16', '10.50.0.0/16'],
    ['10.0.0.1/32', '10.0.0.1/32'],
    ['1.2.3.4/0', '0.0.0.0/0'],
    ['2001:DB8::1/64', '2001:db8::/64'],
    ['2001:0db8:0000:0000:0001:0000:0000:0001/128', '2001:db8::1:0:0:1/128'],
    ['2001:db8:0:1:0:0:0:0/64', '2001:db8:0:1::/64'],
    ['2001:db8:1:1:1:1:0:1/128', '2001:db8:1:1:1:1:0:1/128'],
    ['::1/0', '::/0'],
  ])('should write %s as %s', (cidr, stored) => {
    expect(toStoredCidr(cidr)).toBe(stored);
  });

  it.each(['10.0.0.0', '010.0.0.0/8', '10.0.0.0/33', ':::::/64', '2001:db8::/129'])(
    'should leave the malformed block %s for EC2 to refuse',
    (cidr) => {
      expect(toStoredCidr(cidr)).toBe(cidr);
    },
  );

  it('should keep the notation of an IPv6 address with an IPv4 part', () => {
    expect(toStoredCidr('::ffff:1.2.3.4/128')).toBe('::ffff:1.2.3.4/128');
  });
});
