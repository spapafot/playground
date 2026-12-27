import { describe, expect, it } from 'vitest';

import { testCertificate } from '../domains/domains-test-data';
import { customDomainError } from './custom-domain-rules';

const certificate = testCertificate({
  name: 'shop-cert',
  domainName: 'example.com',
  subjectAlternativeNames: ['example.com', '*.shop.example.com'],
});

const services = [
  {
    name: 'other',
    publicDomainNames: [{ certificateName: 'shop-cert', domainNames: ['Used.shop.example.com'] }],
  },
];

describe('customDomainError', () => {
  it.each(['example.com', 'eu.shop.example.com'])('should accept %s', (domainName) => {
    expect(customDomainError(domainName, { certificate, services })).toBeNull();
  });

  it.each([
    ['', 'Enter a domain name.'],
    ['localhost', 'Enter a domain name such as www.example.com.'],
    ['*.shop.example.com', 'Enter a domain name such as www.example.com.'],
    [
      'www.example.com',
      'The certificate shop-cert is not valid for this domain, so browsers would show a warning. It covers example.com, *.shop.example.com.',
    ],
    ['used.shop.example.com', 'The container service other already has this domain.'],
  ])('should refuse "%s"', (domainName, message) => {
    expect(customDomainError(domainName, { certificate, services })).toBe(message);
  });

  it.each(['shop.example.com', 'a.b.shop.example.com'])(
    'should let a wildcard stand for exactly one label: %s',
    (domainName) => {
      expect(customDomainError(domainName, { certificate, services })).toMatch(/is not valid/);
    },
  );
});
