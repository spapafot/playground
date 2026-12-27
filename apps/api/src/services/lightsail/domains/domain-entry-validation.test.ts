import { describe, expect, it } from 'vitest';
import {
  domainEntryTargetIssue,
  isDomainEntryName,
  isHostName,
  isZoneName,
} from './domain-entry-validation.js';

describe('domainEntryTargetIssue', () => {
  it.each([
    ['A', '192.0.2.10'],
    ['AAAA', '2001:db8::1'],
    ['CNAME', 'example.org'],
    ['CNAME', 'example.org.'],
    ['NS', 'ns1.example.net'],
    ['MX', '10 mail.example.com'],
    ['SRV', '1 10 5060 sip.example.com'],
    ['TXT', '"v=spf1 -all"'],
  ])('should accept a %s record of %s', (type, target) => {
    expect(domainEntryTargetIssue(type, target, false)).toBeNull();
  });

  it.each([
    ['A', 'not-an-ip', /IPv4 address/],
    ['A', '2001:db8::1', /IPv4 address/],
    ['AAAA', '192.0.2.10', /IPv6 address/],
    ['CNAME', 'not a host', /domain name/],
    ['MX', 'mail.example.com', /<priority> <mail server>/],
    ['MX', '70000 mail.example.com', /<priority> <mail server>/],
    ['SRV', '1 10 sip.example.com', /<priority> <weight> <port> <host>/],
    ['SRV', '1 10 99999 sip.example.com', /<priority> <weight> <port> <host>/],
    ['TXT', '   ', /Enter a value/],
    ['PTR', 'x.example.com', /not a record type/],
  ])('should refuse a %s record of "%s"', (type, target, message) => {
    expect(domainEntryTargetIssue(type, target, false)).toMatch(message);
  });

  it('should take the address of a resource for an alias A or AAAA record only', () => {
    const container = '127.0.0.1:9297/lightsail-container-service/us-east-1/lc-ls-dns-api/1a2b';
    expect(domainEntryTargetIssue('A', 'lb-1.us-east-1.lb.lightsail.local', true)).toBeNull();
    expect(domainEntryTargetIssue('AAAA', container, true)).toBeNull();
    expect(domainEntryTargetIssue('A', 'not a name', true)).toMatch(/address of a resource/);
    expect(domainEntryTargetIssue('A', 'example.com/a/path', true)).toMatch(/address/);
    expect(domainEntryTargetIssue('CNAME', 'x.example.com', true)).toMatch(/Only A and AAAA/);
  });
});

describe('name checks', () => {
  it('should take host names with two labels or more and service labels', () => {
    expect(isHostName('example.com')).toBe(true);
    expect(isHostName('_sip._tcp.example.com')).toBe(true);
    expect(isHostName('localhost')).toBe(false);
    expect(isHostName('-bad.example.com')).toBe(false);
  });

  it('should allow a wildcard first label in record names only', () => {
    expect(isDomainEntryName('*.example.com')).toBe(true);
    expect(isZoneName('*.example.com')).toBe(false);
  });

  it('should refuse zone names with underscores or a single label', () => {
    expect(isZoneName('lc-ls-dns-a.example.com')).toBe(true);
    expect(isZoneName('under_score.example.com')).toBe(false);
    expect(isZoneName('com')).toBe(false);
  });
});
