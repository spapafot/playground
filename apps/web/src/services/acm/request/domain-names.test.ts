import { describe, expect, it } from 'vitest';

import { validateDomainNames } from './domain-names';

describe('validateDomainNames', () => {
  it('should accept names, a wildcard and surrounding spaces', () => {
    expect(validateDomainNames([' example.net ', '*.example.net', 'a.b.example.net'])).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it.each(['localhost', 'https://example.net', 'www.*.example.net', '-a.example.net', 'a b.net'])(
    'should refuse %s',
    (name) => {
      expect(validateDomainNames([name])[0]).toMatch(/^Enter a fully qualified domain name/);
    },
  );

  it('should ask for the Punycode form of an internationalized name', () => {
    expect(validateDomainNames(['bücher.example.net'])[0]).toMatch(/^Enter the name in Punycode/);
    expect(validateDomainNames(['xn--bcher-kva.example.net'])).toEqual([undefined]);
  });

  it('should ask for a name in an empty row', () => {
    expect(validateDomainNames(['example.net', ' '])).toEqual([undefined, 'Enter a domain name.']);
  });

  it('should refuse a name of more than 64 characters only in the first row', () => {
    const longName = `${'a'.repeat(60)}.example.net`;

    expect(validateDomainNames([longName])[0]).toMatch(/up to 64 characters/);
    expect(validateDomainNames(['example.net', longName])).toEqual([undefined, undefined]);
  });

  it('should refuse a repeated name whatever its case', () => {
    expect(validateDomainNames(['example.net', 'EXAMPLE.net'])).toEqual([
      undefined,
      'This name is already in the list.',
    ]);
  });
});
