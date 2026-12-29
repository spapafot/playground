import type { RecordType } from '../route53-types';
import { isIpv4, isIpv6 } from './ip-address';

const MAX_STRING_LENGTH = 255;
const MAX_UINT16 = 65_535;
const MAX_UINT8 = 255;
/** One string in quotation marks. A quotation mark or a backslash in it has a backslash before. */
const QUOTED_STRING = /"((?:[^"\\]|\\.)*)"/y;
const ESCAPE = /\\(?:\d{3}|.)/g;
const HOST_PATTERN = /^\S+$/;
const HEX_PATTERN = /^[0-9a-f]+$/i;

function isNumberUpTo(text: string | undefined, maximum: number): boolean {
  return text !== undefined && /^\d+$/.test(text) && Number(text) <= maximum;
}

function areNumbersUpTo(texts: readonly (string | undefined)[], maximum: number): boolean {
  return texts.every((text) => isNumberUpTo(text, maximum));
}

/** The problem of a TXT or SPF value: one or more strings in quotation marks. */
function checkStrings(value: string): string | undefined {
  let position = 0;
  while (position < value.length) {
    QUOTED_STRING.lastIndex = position;
    const match = QUOTED_STRING.exec(value);
    if (!match) return 'Enclose each string in quotation marks, for example "text".';
    const length = [...(match[1] ?? '').replace(ESCAPE, '.')].length;
    if (length > MAX_STRING_LENGTH) {
      return `A string can have up to ${MAX_STRING_LENGTH} characters. Split a longer text into several strings on one line: "first part" "second part".`;
    }
    position = QUOTED_STRING.lastIndex;
    const blanks = /\s*/y;
    blanks.lastIndex = position;
    blanks.exec(value);
    // Two strings need a blank between them
    if (blanks.lastIndex === position && position < value.length) {
      return 'Put a blank between two strings, for example "first part" "second part".';
    }
    position = blanks.lastIndex;
  }
  return undefined;
}

interface TypeRule {
  /** What the console names as an example in the field. */
  placeholder: string;
  /** Answers why a value is not one of this type. */
  check: (value: string, fields: string[]) => string | undefined;
}

function pattern(isValid: (fields: string[], value: string) => boolean, message: string) {
  return (value: string, fields: string[]) => (isValid(fields, value) ? undefined : message);
}

const HOST_MESSAGE = 'Enter one domain name on each line.';
const isHost = ([host = '', ...rest]: string[]) => rest.length === 0 && HOST_PATTERN.test(host);
const isServiceBinding = ([priority, target, ...parameters]: string[]) =>
  isNumberUpTo(priority, MAX_UINT16) &&
  target !== undefined &&
  !target.includes('=') &&
  (Number(priority) > 0 || parameters.length === 0);
const isHexAfter = (texts: readonly string[]) => HEX_PATTERN.test(texts.join(''));

const TYPE_RULES: Record<RecordType, TypeRule> = {
  A: {
    placeholder: '192.0.2.235',
    check: pattern((_fields, value) => isIpv4(value), 'Enter an IPv4 address on each line.'),
  },
  AAAA: {
    placeholder: '2001:0db8:85a3:0:0:8a2e:0370:7334',
    check: pattern((_fields, value) => isIpv6(value), 'Enter an IPv6 address on each line.'),
  },
  CNAME: { placeholder: 'www.example.com', check: pattern(isHost, 'Enter one domain name.') },
  MX: {
    placeholder: '10 mailserver.example.com',
    check: pattern(
      ([priority, ...host]) => isNumberUpTo(priority, MAX_UINT16) && isHost(host),
      'Enter a priority and a mail server on each line, for example 10 mx.example.com.',
    ),
  },
  TXT: { placeholder: '"sample text entries"', check: checkStrings },
  SPF: { placeholder: '"v=spf1 ip4:192.0.2.0/24 -all"', check: checkStrings },
  PTR: { placeholder: 'www.example.com', check: pattern(isHost, HOST_MESSAGE) },
  SRV: {
    placeholder: '1 10 5269 xmpp-server.example.com',
    check: pattern(
      ([priority, weight, port, ...host]) =>
        areNumbersUpTo([priority, weight, port], MAX_UINT16) && isHost(host),
      'Enter priority, weight, port and domain name on each line.',
    ),
  },
  NAPTR: {
    placeholder: '100 50 "u" "E2U+sip" "!^.*$!sip:info@example.com!" .',
    check: (value) =>
      /^\d+\s+\d+\s+"[^"]*"\s+"[^"]*"\s+"(?:[^"\\]|\\.)*"\s+\S+$/.test(value)
        ? undefined
        : 'Enter order, preference, "flags", "service", "regexp" and replacement on each line.',
  },
  CAA: {
    placeholder: '0 issue "caa.example.com"',
    check: (value) =>
      isNumberUpTo(value.split(/\s+/)[0], MAX_UINT8) &&
      /^\d+\s+[a-z0-9]+\s+"(?:[^"\\]|\\.)*"$/i.test(value)
        ? undefined
        : 'Enter flags, tag and "value" on each line, for example 0 issue "ca.example.com".',
  },
  NS: { placeholder: 'ns1.example.com', check: pattern(isHost, HOST_MESSAGE) },
  DS: {
    placeholder: '12345 3 1 123456789abcdef67890123456789abcdef67890',
    check: pattern(
      ([keyTag, algorithm, digestType, ...digest]) =>
        isNumberUpTo(keyTag, MAX_UINT16) &&
        areNumbersUpTo([algorithm, digestType], MAX_UINT8) &&
        isHexAfter(digest),
      'Enter key tag, algorithm, digest type and digest on each line.',
    ),
  },
  TLSA: {
    placeholder: '3 1 1 d2abde240d7cd3ee6b4b28c54df034b97983a1d16e8a410e4561cb106618e971',
    check: pattern(
      ([usage, selector, matchingType, ...data]) =>
        areNumbersUpTo([usage, selector, matchingType], MAX_UINT8) && isHexAfter(data),
      'Enter certificate usage, selector, matching type and certificate data on each line.',
    ),
  },
  SSHFP: {
    placeholder: '4 2 123456789abcdef67890123456789abcdef67890123456789abcdef123456789',
    check: pattern(
      ([algorithm, hashType, ...fingerprint]) =>
        areNumbersUpTo([algorithm, hashType], MAX_UINT8) && isHexAfter(fingerprint),
      'Enter key algorithm, hash type and fingerprint on each line.',
    ),
  },
  HTTPS: {
    placeholder: '1 . alpn="h2,h3"',
    check: pattern(
      isServiceBinding,
      'Enter priority, target name and parameters on each line, for example 1 . alpn="h2,h3".',
    ),
  },
  SVCB: {
    placeholder: '1 svc.example.com. port="8443"',
    check: pattern(
      isServiceBinding,
      'Enter priority, target name and parameters on each line, for example 1 svc.example.com. port="8443".',
    ),
  },
  SOA: {
    placeholder: 'ns1.example.com hostmaster.example.com 1 7200 900 1209600 86400',
    check: pattern(
      ([primary, contact, ...numbers]) =>
        primary !== undefined &&
        contact !== undefined &&
        numbers.length === 5 &&
        numbers.every((text) => /^\d+$/.test(text)),
      'Enter name server, contact, serial, refresh, retry, expire and minimum TTL.',
    ),
  },
};

/** Route 53 takes one value only for these. */
const SINGLE_VALUE_TYPES: readonly RecordType[] = ['CNAME', 'SOA'];

export function valuePlaceholder(type: RecordType): string {
  return TYPE_RULES[type].placeholder;
}

/**
 * The first problem of the values, with its line when there are several. The record works with its
 * `storedValues`, so these must not block a change of the others.
 */
export function checkValues(
  type: RecordType,
  values: readonly string[],
  storedValues: readonly string[] = [],
): string | undefined {
  if (values.length === 0) return 'Enter a value.';
  if (values.length > 1 && SINGLE_VALUE_TYPES.includes(type)) {
    return `A record of the type ${type} can have only one value.`;
  }
  const untouchedValues = [...storedValues];
  for (const [index, value] of values.entries()) {
    const storedIndex = untouchedValues.indexOf(value);
    if (storedIndex !== -1) {
      untouchedValues.splice(storedIndex, 1);
      continue;
    }
    // The same value twice says nothing more, and DNS has no such record
    const problem =
      values.indexOf(value) < index
        ? 'This value is there already. Enter each value once.'
        : TYPE_RULES[type].check(value, value.split(/\s+/));
    if (problem) return values.length > 1 ? `Line ${index + 1}: ${problem}` : problem;
  }
  return undefined;
}

/**
 * One value for each line. A line that is a value of the loaded record stays as it is stored,
 * and others lose only the blanks around them.
 */
export function readValues(text: string, loadedValues: readonly string[] = []): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => (loadedValues.includes(line) ? line : line.trim()))
    .filter((line) => line !== '');
}
