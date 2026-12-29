import { describe, expect, it } from 'vitest';

import type { NewRecord } from '../route53-types';
import { parseZoneFile } from './zone-file';

const ZONE = 'shop.test';

/** "name type ttl value|value" of every record, for a file without a problem. */
function read(zoneFile: string): string[] {
  const { records, problems } = parseZoneFile(zoneFile, ZONE);
  expect(problems).toEqual([]);
  return records.map(({ name, type, ttl, values }) => `${name} ${type} ${ttl} ${values.join('|')}`);
}

function problemsOf(zoneFile: string): string[] {
  return parseZoneFile(zoneFile, ZONE).problems.map(({ line, message }) => `${line}: ${message}`);
}

describe('parseZoneFile', () => {
  it('should make a simple record that is not protected', () => {
    expect(parseZoneFile('www 300 IN A 203.0.113.1', ZONE)).toEqual({
      records: [
        {
          name: 'www.shop.test',
          type: 'A',
          setIdentifier: null,
          ttl: 300,
          values: ['203.0.113.1'],
          alias: null,
          routing: { policy: 'simple' },
          healthCheckId: null,
          isProtected: false,
        } satisfies NewRecord,
      ],
      problems: [],
      skippedCount: 0,
    });
  });

  it('should read an empty file as no records', () => {
    expect(parseZoneFile('\n  \n; only a comment\n', ZONE)).toEqual({
      records: [],
      problems: [],
      skippedCount: 0,
    });
  });

  it('should read the example of the console', () => {
    expect(read('subdomain1 0s A 10.0.0.0\nsubdomain2 0s CNAME example.com.')).toEqual([
      'subdomain1.shop.test A 0 10.0.0.0',
      'subdomain2.shop.test CNAME 0 example.com.',
    ]);
  });

  describe('names', () => {
    it('should complete a relative name, and take one with a dot at its end as it is', () => {
      expect(read('www 60 A 203.0.113.1\nApi.Shop.Test. 60 A 203.0.113.2')).toEqual([
        'www.shop.test A 60 203.0.113.1',
        'api.shop.test A 60 203.0.113.2',
      ]);
    });

    it('should read @ as the origin, also in a value', () => {
      expect(read('@ 60 A 203.0.113.1\nwww 60 CNAME @')).toEqual([
        'shop.test A 60 203.0.113.1',
        'www.shop.test CNAME 60 shop.test.',
      ]);
    });

    it('should use the name of the record before for a line that starts with a blank', () => {
      expect(read('www 60 A 203.0.113.1\n    60 AAAA 2001:db8::1\n\tTXT "text"')).toEqual([
        'www.shop.test A 60 203.0.113.1',
        'www.shop.test AAAA 60 2001:db8::1',
        'www.shop.test TXT 60 "text"',
      ]);
    });

    it('should keep the name over a comment, an empty line and a directive', () => {
      expect(read('www 60 A 203.0.113.1\n  ; comment\n\n$TTL 5\n  AAAA 2001:db8::1')).toEqual([
        'www.shop.test A 60 203.0.113.1',
        'www.shop.test AAAA 5 2001:db8::1',
      ]);
    });

    it('should read a wildcard, also written as a number', () => {
      expect(read('*.dev 60 A 203.0.113.1\n\\042.old 60 A 203.0.113.2')).toEqual([
        '*.dev.shop.test A 60 203.0.113.1',
        '*.old.shop.test A 60 203.0.113.2',
      ]);
    });

    it('should not take an escaped dot for the end of a name', () => {
      expect(read('a\\. 60 A 203.0.113.1')).toEqual(['a\\..shop.test A 60 203.0.113.1']);
    });
  });

  describe('$ORIGIN', () => {
    it('should complete names with the last origin, which can be relative itself', () => {
      expect(
        read('$ORIGIN dev\nwww 60 A 203.0.113.1\n$ORIGIN shop.test.\nwww 60 CNAME www.dev'),
      ).toEqual([
        'www.dev.shop.test A 60 203.0.113.1',
        'www.shop.test CNAME 60 www.dev.shop.test.',
      ]);
    });

    it('should not move a line without a name to the new origin', () => {
      expect(read('www 60 A 203.0.113.1\n$ORIGIN dev\n  AAAA 2001:db8::1')).toEqual([
        'www.shop.test A 60 203.0.113.1',
        'www.shop.test AAAA 60 2001:db8::1',
      ]);
    });
  });

  describe('TTL and class', () => {
    it.each([
      ['www 60 IN A 203.0.113.1', 60],
      ['www IN 60 A 203.0.113.1', 60],
      ['www 60 A 203.0.113.1', 60],
      ['www 1h30m in a 203.0.113.1', 5400],
      ['www 2D A 203.0.113.1', 172_800],
      ['www 1w A 203.0.113.1', 604_800],
      ['$TTL 5m\nwww A 203.0.113.1', 300],
      ['$TTL 5m\nwww 7 A 203.0.113.1', 7],
      ['a 9 TXT "x"\nwww A 203.0.113.1', 9],
    ])('should read %j', (zoneFile, ttl) => {
      expect(parseZoneFile(zoneFile, ZONE).records.at(-1)).toMatchObject({ type: 'A', ttl });
    });

    it('should name the line of a record without any TTL', () => {
      expect(problemsOf('\nwww A 203.0.113.1')).toEqual([
        '2: The record has no TTL. Add one to it, or a line with $TTL above it.',
      ]);
    });

    it('should refuse another class than IN', () => {
      expect(problemsOf('www 60 CH TXT "x"')).toEqual(['1: The class CH is not supported.']);
    });
  });

  describe('comments and parentheses', () => {
    it('should leave a comment out, but not a semicolon in a string', () => {
      expect(read('@ 60 TXT "v=DKIM1; k=rsa" ; the key')).toEqual([
        'shop.test TXT 60 "v=DKIM1; k=rsa"',
      ]);
    });

    it('should read an entry over several lines in parentheses, with comments in it', () => {
      expect(
        read('key 60 TXT ( "first" ; one\n  "second (2)" ; two\n)\nwww 60 A 203.0.113.1'),
      ).toEqual(['key.shop.test TXT 60 "first" "second (2)"', 'www.shop.test A 60 203.0.113.1']);
    });

    it.each([
      ['www 60 A 203.0.113.1\nkey 60 TXT ( "a"\n', '2: The parenthesis is not closed.'],
      ['www 60 A 203.0.113.1 )', '1: A parenthesis is closed that was not opened.'],
      ['key 60 TXT ( "a"\n( "b" ) )', '2: A parenthesis is open already.'],
      ['key 60 TXT "a\nb"', '1: A quoted string has no closing quotation mark.'],
    ])('should refuse %j', (zoneFile, problem) => {
      expect(problemsOf(zoneFile)).toEqual([problem]);
    });
  });

  describe('values', () => {
    it('should put lines of one name and type into one record', () => {
      expect(read('@ 60 MX 10 mail\n@ 60 MX 20 mx.example.com.')).toEqual([
        'shop.test MX 60 10 mail.shop.test.|20 mx.example.com.',
      ]);
    });

    it('should refuse another TTL for the same name and type', () => {
      expect(problemsOf('www 60 A 203.0.113.1\nwww 90 A 203.0.113.2')).toEqual([
        '2: The A records of www.shop.test need the same TTL. A line above has 60.',
      ]);
    });

    it('should complete the names in the values of every type that has some', () => {
      expect(
        read(
          [
            '$TTL 60',
            'sub NS ns1',
            'ptr PTR www',
            '_sip._tcp SRV 1 10 5060 sip',
            'naptr NAPTR 100 50 "u" "E2U+sip" "!^.*$!sip:info@example.com!" .',
            'web HTTPS 1 . alpn="h2,h3"',
            'svc SVCB 1 pool port=8443',
          ].join('\n'),
        ),
      ).toEqual([
        'sub.shop.test NS 60 ns1.shop.test.',
        'ptr.shop.test PTR 60 www.shop.test.',
        '_sip._tcp.shop.test SRV 60 1 10 5060 sip.shop.test.',
        'naptr.shop.test NAPTR 60 100 50 "u" "E2U+sip" "!^.*$!sip:info@example.com!" .',
        'web.shop.test HTTPS 60 1 . alpn="h2,h3"',
        'svc.shop.test SVCB 60 1 pool.shop.test. port=8443',
      ]);
    });

    it('should add the quotation marks that a zone file can leave out', () => {
      expect(read('$TTL 60\n@ TXT one "two three"\n@ CAA 0 issue ca.example.com')).toEqual([
        'shop.test TXT 60 "one" "two three"',
        'shop.test CAA 60 0 issue "ca.example.com"',
      ]);
    });

    it('should keep the escapes of a string, with numbers as Route 53 writes them', () => {
      expect(read('@ 60 TXT "say \\"hi\\" \\\\ caf\\195\\169"')).toEqual([
        'shop.test TXT 60 "say \\"hi\\" \\\\ caf\\303\\251"',
      ]);
    });

    it('should drop a backslash that a string of Route 53 would keep', () => {
      // Arrange
      const zoneFile = [
        '$TTL 60',
        'k._domainkey TXT "v=DKIM1\\; k=rsa\\; p=AAAA"',
        'plain TXT v=DKIM1\\;\\ k=rsa',
        '@ CAA 0 iodef "mailto:a\\@example.com"',
        'sip NAPTR 100 50 "s" "SIP+D2U" "!^(.*)$!sip:\\\\1\\@example.com!" .',
      ].join('\n');

      // Act and assert
      expect(read(zoneFile)).toEqual([
        'k._domainkey.shop.test TXT 60 "v=DKIM1; k=rsa; p=AAAA"',
        'plain.shop.test TXT 60 "v=DKIM1; k=rsa"',
        'shop.test CAA 60 0 iodef "mailto:a@example.com"',
        'sip.shop.test NAPTR 60 100 50 "s" "SIP+D2U" "!^(.*)$!sip:\\\\1@example.com!" .',
      ]);
    });

    it('should keep an escaped dot of a name in a value', () => {
      expect(read('www 60 CNAME first\\.last.example.com.')).toEqual([
        'www.shop.test CNAME 60 first\\.last.example.com.',
      ]);
    });

    it('should take a line that is there twice once', () => {
      expect(
        read(
          'a 60 A 203.0.113.1\na 60 A 203.0.113.2\na 60 A 203.0.113.1\nw 60 CNAME a\nw 60 CNAME a',
        ),
      ).toEqual(['a.shop.test A 60 203.0.113.1|203.0.113.2', 'w.shop.test CNAME 60 a.shop.test.']);
    });

    it('should join a long number that is split over several words', () => {
      expect(read('sub 60 DS 12345 13 2 ( 123456789ABCDEF\n 67890 )')).toEqual([
        'sub.shop.test DS 60 12345 13 2 123456789ABCDEF67890',
      ]);
    });

    it.each([
      ['www 60 A 192.0.2.300', '1: Enter an IPv4 address on each line.'],
      ['www 60 A', '1: The A record has no value.'],
      ['www 60', '1: The record has no type.'],
      ['www 60 DNSKEY 257 3 13 abc', '1: DNSKEY is not a record type of Route 53.'],
      ['www 60 CNAME a\nwww 60 CNAME b', '2: A record of the type CNAME can have only one value.'],
      [
        'www.example.com. 60 A 203.0.113.1',
        '1: The name www.example.com is not in the hosted zone shop.test.',
      ],
      [
        'notshop.test. 60 A 203.0.113.1',
        '1: The name notshop.test is not in the hosted zone shop.test.',
      ],
      ['  60 A 203.0.113.1', '1: The first record needs a name.'],
      ['$INCLUDE other.zone', '1: $INCLUDE is not supported.'],
      ['$GENERATE 1-9 a$ A 192.0.2.$', '1: $GENERATE is not supported.'],
      ['$TTL soon', '1: soon is not a TTL.'],
      ['$ORIGIN', '1: $ORIGIN has no value.'],
      ['@ 60 TXT "\\999"', '1: \\999 is not a character. The highest number is 255.'],
      ['@ 60 TXT "\\1"', '1: \\1 is not a character. Write three digits, or \\\\ for a backslash.'],
    ])('should refuse %j with its line', (zoneFile, problem) => {
      expect(problemsOf(zoneFile)).toEqual([problem]);
    });
  });

  it('should skip the NS and SOA records of the zone itself, but not those of a subdomain', () => {
    // Arrange
    const zoneFile = [
      '$ORIGIN shop.test.',
      '$TTL 3600',
      '@ IN SOA ns1.example.com. host.example.com. (',
      '  2026010101 ; serial',
      '  7200 900 1209600 86400 )',
      '  IN NS ns1.example.com.',
      '  IN NS ns2.example.com.',
      'dev IN NS ns1.example.com.',
    ].join('\n');

    // Act
    const { records, problems, skippedCount } = parseZoneFile(zoneFile, 'shop.test');

    // Assert
    expect(problems).toEqual([]);
    expect(records.map(({ name, type }) => `${name} ${type}`)).toEqual(['dev.shop.test NS']);
    expect(skippedCount).toBe(3);
  });

  it('should skip the NS and SOA records of the zone itself also when they have no TTL', () => {
    // Arrange
    const zoneFile = [
      '@ IN SOA ns1.example.com. host.example.com. 1 7200 900 1209600 86400',
      '@ IN NS ns1.example.com.',
      'www 300 IN A 203.0.113.1',
    ].join('\n');

    // Act
    const { records, problems, skippedCount } = parseZoneFile(zoneFile, ZONE);

    // Assert
    expect(problems).toEqual([]);
    expect(records.map(({ name }) => name)).toEqual(['www.shop.test']);
    expect(skippedCount).toBe(2);
  });

  it('should name every line with a problem and still read the others', () => {
    // Act
    const { records, problems } = parseZoneFile(
      'a 60 A 203.0.113.1\nb 60 A x\nc 60 A 192.0.2.3\nd 60 MX mail',
      ZONE,
    );

    // Assert
    expect(problems.map(({ line }) => line)).toEqual([2, 4]);
    expect(records.map(({ name }) => name)).toEqual(['a.shop.test', 'c.shop.test']);
  });

  describe('the size of one change', () => {
    const lines = (count: number, toLine: (index: number) => string) =>
      Array.from({ length: count }, (_item, index) => toLine(index)).join('\n');
    const twoValues = (index: number) => `n${index} 60 A 203.0.113.1\nn${index} 60 A 203.0.113.2`;
    /** 200 characters with the quotation marks. */
    const text = (index: number) => `n${index} 60 TXT "${'x'.repeat(198)}"`;

    it('should take as many values and characters as Route 53 does', () => {
      expect(problemsOf(lines(500, twoValues))).toEqual([]);
      expect(problemsOf(lines(160, text))).toEqual([]);
    });

    it('should refuse more values, also when they belong to fewer records', () => {
      expect(problemsOf(lines(501, twoValues))).toEqual([
        '1: The zone file has 1002 values. Import up to 1000 at a time.',
      ]);
    });

    it('should refuse more characters', () => {
      expect(problemsOf(`${lines(160, text)}\nwww 60 A 203.0.113.1`)).toEqual([
        '1: The values of the zone file have 32011 characters. Import up to 32000 at a time.',
      ]);
    });
  });
});
