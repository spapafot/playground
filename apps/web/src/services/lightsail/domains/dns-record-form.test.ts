import { describe, expect, it } from 'vitest';

import {
  draftFromEntry,
  emptyRecordDraft,
  isIpv4Address,
  isIpv6Address,
  recordDraftErrors,
  recordName,
  subdomainOf,
  toEntryInput,
} from './dns-record-form';
import { domainNameError, formatAttachedResources, nextCertificateName } from './domains-format';

const ZONE = 'example.com';

describe('record names', () => {
  it('should join a subdomain to the zone and take it apart again', () => {
    expect(recordName('www', ZONE)).toBe('www.example.com');
    expect(recordName('  ', ZONE)).toBe(ZONE);
    expect(subdomainOf('www.example.com', ZONE)).toBe('www');
    expect(subdomainOf('EXAMPLE.com', ZONE)).toBe('');
    expect(subdomainOf('_sip._tcp.example.com', ZONE)).toBe('_sip._tcp');
  });
});

describe('record drafts', () => {
  it('should split MX and SRV values for editing and join them again', () => {
    const mx = draftFromEntry(
      { id: '1', name: ZONE, type: 'MX', target: '10 mail.example.com', isAlias: false },
      ZONE,
    );
    const srv = draftFromEntry(
      {
        id: '2',
        name: `_sip._tcp.${ZONE}`,
        type: 'SRV',
        target: '1 10 5060 sip.example.com',
        isAlias: false,
      },
      ZONE,
    );

    expect(mx).toMatchObject({ priority: '10', host: 'mail.example.com', subdomain: '' });
    expect(toEntryInput(srv, ZONE)).toEqual({
      name: `_sip._tcp.${ZONE}`,
      type: 'SRV',
      target: '1 10 5060 sip.example.com',
      isAlias: false,
    });
  });

  it('should keep an alias A record as an alias', () => {
    const draft = draftFromEntry(
      { id: '3', name: `lb.${ZONE}`, type: 'A', target: 'lb-1.lb.lightsail.local', isAlias: true },
      ZONE,
    );

    expect(toEntryInput(draft, ZONE)).toMatchObject({
      isAlias: true,
      target: 'lb-1.lb.lightsail.local',
    });
  });

  it('should report the fields to fix for each type', () => {
    expect(recordDraftErrors({ ...emptyRecordDraft('A'), value: '300.1.1.1' })).toEqual({
      value: 'Enter an IPv4 address such as 192.0.2.10.',
    });
    expect(recordDraftErrors({ ...emptyRecordDraft('AAAA'), value: '2001:db8::1' })).toEqual({});
    expect(
      recordDraftErrors({ ...emptyRecordDraft('SRV'), port: '70000', host: 'sip.example.com' }),
    ).toEqual({ port: 'Enter a port from 0 to 65,535.' });
    expect(recordDraftErrors({ ...emptyRecordDraft('TXT'), subdomain: 'bad name' })).toMatchObject({
      subdomain: expect.stringContaining('Use letters'),
      value: 'Enter the text of the record.',
    });
    expect(recordDraftErrors({ ...emptyRecordDraft('A'), isAlias: true })).toEqual({
      aliasTarget: 'Choose a load balancer, distribution or container service.',
    });
    expect(
      recordDraftErrors({ ...emptyRecordDraft('CNAME'), subdomain: '*', value: 'www.example.org' }),
    ).toEqual({});
  });

  it('should tell IP addresses apart', () => {
    expect(isIpv4Address('192.0.2.10')).toBe(true);
    expect(isIpv4Address('192.0.2.010')).toBe(false);
    expect(isIpv4Address('192.0.2')).toBe(false);
    expect(isIpv6Address('2001:db8::1')).toBe(true);
    expect(isIpv6Address('::ffff:192.0.2.1')).toBe(true);
    expect(isIpv6Address('2001:db8::g')).toBe(false);
    expect(isIpv6Address('192.0.2.10')).toBe(false);
  });
});

describe('domains format', () => {
  it('should check domain names and pick the next certificate name', () => {
    expect(domainNameError('www.example.com')).toBeNull();
    expect(domainNameError('')).toBe('Enter a domain name.');
    expect(domainNameError('*.example.com')).toMatch(/Enter a domain name such as example.com/);
    expect(nextCertificateName(['certificate-1', 'Certificate-2'])).toBe('Certificate-3');
    expect(formatAttachedResources(0)).toBe('-');
    expect(formatAttachedResources(2)).toBe('2 resources');
  });
});
