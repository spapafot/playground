import { describe, expect, it } from 'vitest';

import type { RecordType } from '../route53-types';
import { checkValues, readValues } from './record-values';

const LONGEST_STRING = 'x'.repeat(255);

describe('checkValues', () => {
  it.each<[RecordType, string[]]>([
    ['A', ['203.0.113.1', '192.0.2.255']],
    ['AAAA', ['2001:db8::1', '::1', '2001:0db8:85a3:0:0:8a2e:0370:7334']],
    ['CNAME', ['www.example.com']],
    ['MX', ['10 mx.example.com', '0 .']],
    ['TXT', ['"v=spf1 -all"']],
    ['TXT', ['"first" "second"']],
    ['TXT', ['""']],
    ['TXT', ['"with \\"quotes\\" and ; and \\\\ and \\303\\251"']],
    ['TXT', [`"${LONGEST_STRING}" "${LONGEST_STRING}"`]],
    ['SPF', ['"v=spf1 ip4:192.0.2.0/24 -all"']],
    ['PTR', ['www.example.com']],
    ['SRV', ['1 10 5269 xmpp.example.com']],
    ['NAPTR', ['100 50 "u" "E2U+sip" "!^.*$!sip:info@example.com!" .']],
    ['CAA', ['0 issue "ca.example.com"', '128 iodef "mailto:a@example.com"']],
    ['NS', ['ns1.example.com.']],
    ['DS', ['12345 13 2 123456789ABCDEF 67890']],
    ['TLSA', ['3 1 1 d2abde240d7c']],
    ['SSHFP', ['4 2 123456789abcdef']],
    ['HTTPS', ['1 . alpn="h2,h3" ipv4hint=203.0.113.1', '0 pool.example.com']],
    ['SVCB', ['1 svc.example.com. port="8443"']],
    ['SOA', ['ns1.example.com. host.example.com. 1 7200 900 1209600 86400']],
  ])('should accept the values of a record of the type %s: %j', (type, values) => {
    expect(checkValues(type, values)).toBeUndefined();
  });

  it.each<[RecordType, string[], string]>([
    ['A', [], 'Enter a value.'],
    ['A', ['192.0.2.300'], 'Enter an IPv4 address on each line.'],
    ['A', ['2001:db8::1'], 'Enter an IPv4 address on each line.'],
    ['A', ['203.0.113.1', '192.0.2'], 'Line 2: Enter an IPv4 address on each line.'],
    ['A', ['203.0.113.1', '203.0.113.2', '203.0.113.1'], 'Line 3: This value is there already.'],
    ['AAAA', ['203.0.113.1'], 'Enter an IPv6 address on each line.'],
    ['CNAME', ['a.example.com', 'b.example.com'], 'can have only one value'],
    ['MX', ['mx.example.com'], 'Enter a priority and a mail server'],
    ['TXT', ['v=spf1 -all'], 'Enclose each string in quotation marks'],
    ['TXT', ['"open'], 'Enclose each string in quotation marks'],
    ['TXT', ['"one""two"'], 'Put a blank between two strings'],
    ['TXT', [`"${LONGEST_STRING}x"`], 'A string can have up to 255 characters.'],
    ['SRV', ['1 10 xmpp.example.com'], 'Enter priority, weight, port'],
    ['CAA', ['0 issue ca.example.com'], 'Enter flags, tag and "value"'],
    ['CAA', ['256 issue "ca.example.com"'], 'Enter flags, tag and "value"'],
    ['HTTPS', ['alpn="h2"'], 'Enter priority, target name'],
    ['DS', ['12345 13 2 xyz'], 'Enter key tag'],
  ])('should refuse %s %j', (type, values, message) => {
    expect(checkValues(type, values)).toContain(message);
  });

  it('should check only the values that the record does not have yet', () => {
    // Arrange
    const stored = ['0 issue ca.example.com', '0 issue "a.example"', '0 issue "a.example"'];

    // Act and assert
    expect(checkValues('CAA', stored, stored)).toBeUndefined();
    expect(checkValues('CAA', [...stored, '0 issue "b.example"'], stored)).toBeUndefined();
    expect(checkValues('CAA', [...stored, '0 issue b.example'], stored)).toContain('Line 4: Enter');
    expect(checkValues('CAA', [...stored, '0 issue "a.example"'], stored)).toContain(
      'Line 4: This value is there already.',
    );
  });
});

describe('readValues', () => {
  it('should read one value from each line without the blanks around it', () => {
    expect(readValues('  203.0.113.1 \r\n\n203.0.113.2\n')).toEqual(['203.0.113.1', '203.0.113.2']);
  });

  it('should keep a line that is a stored value as it is stored', () => {
    // Arrange
    const stored = '"text" ';

    // Act
    const values = readValues(`${stored}\n "new" `, [stored]);

    // Assert
    expect(values).toEqual([stored, '"new"']);
  });
});
