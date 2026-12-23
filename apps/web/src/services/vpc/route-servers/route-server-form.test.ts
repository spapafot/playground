import { describe, expect, it } from 'vitest';

import {
  formatMinutes,
  NEW_PEER,
  parseAsn,
  parseIpv4Address,
  toPeerSettings,
} from './route-server-form';

describe('parseAsn', () => {
  it.each([
    ['1', 1],
    [' 65001 ', 65_001],
    ['4294967295', 4_294_967_295],
  ])('should accept "%s"', (text, asn) => {
    expect(parseAsn(text)).toBe(asn);
  });

  it.each(['', '0', '-1', '1.5', '1e3', '4294967296', 'abc'])('should refuse "%s"', (text) => {
    expect(parseAsn(text)).toBeNull();
  });
});

describe('parseIpv4Address', () => {
  it.each(['10.0.1.50', '255.255.255.255', ' 0.0.0.0 '])('should accept "%s"', (text) => {
    expect(parseIpv4Address(text)).toBe(text.trim());
  });

  it.each(['', '10.0.1', '10.0.1.256', '10.0.1.5.6', '10.0.1.', '10.0.1.0/24', 'fd00::1'])(
    'should refuse "%s"',
    (text) => {
      expect(parseIpv4Address(text)).toBeNull();
    },
  );
});

describe('toPeerSettings', () => {
  const draft = { ...NEW_PEER, endpointId: 'rse-0a', peerAddress: '10.0.1.50', peerAsn: '65002' };

  it('should build the request with BGP keepalive by default', () => {
    expect(toPeerSettings(draft)).toEqual({
      endpointId: 'rse-0a',
      peerAddress: '10.0.1.50',
      peerAsn: 65_002,
      livenessDetection: 'bgp-keepalive',
    });
  });

  it.each([{ endpointId: null }, { peerAddress: 'nope' }, { peerAsn: '0' }])(
    'should send nothing with %o',
    (invalid) => {
      expect(toPeerSettings({ ...draft, ...invalid })).toBeNull();
    },
  );
});

describe('formatMinutes', () => {
  it('should name one minute, several and none', () => {
    expect([1, 3, null].map(formatMinutes)).toEqual(['1 minute', '3 minutes', '-']);
  });
});
