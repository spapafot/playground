import { describe, expect, it } from 'vitest';

import { readBlocks, validateLocation } from './cidr-form';

const OFFICE = { name: 'office', cidrBlocks: ['192.0.2.0/24'] };

describe('readBlocks', () => {
  it('should read one block on each line and leave out repeated ones', () => {
    expect(readBlocks('192.0.2.0/24\n\n 2001:db8::/32 \n192.0.2.0/24')).toEqual([
      '192.0.2.0/24',
      '2001:db8::/32',
    ]);
  });
});

describe('validateLocation', () => {
  it('should accept a location with IPv4 and IPv6 blocks', () => {
    const draft = { key: 0, name: 'desk', blocksText: '192.0.2.128/25\n2001:db8::/32' };

    expect(validateLocation(draft, [OFFICE])).toEqual({});
  });

  it.each([
    ['a name with a blank', 'my desk', '192.0.2.128/25', 'name', /^Enter up to 16/],
    ['a name that is taken', 'office', '192.0.2.128/25', 'name', /has a location with this name/],
    ['no block', 'desk', ' ', 'blocksText', /at least one/],
    ['an address', 'desk', '203.0.113.1', 'blocksText', /^203\.0\.113\.1 is not a CIDR block/],
    ['a block of another location', 'desk', '192.0.2.0/24', 'blocksText', /in the location office/],
  ] as const)('should refuse %s', (_case, name, blocksText, field, message) => {
    const errors = validateLocation({ key: 0, name, blocksText }, [OFFICE]);

    expect(Object.keys(errors)).toEqual([field]);
    expect(errors[field]).toMatch(message);
  });
});
