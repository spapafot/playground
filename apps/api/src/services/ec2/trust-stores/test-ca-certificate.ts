import { generateKeyPairSync, sign } from 'node:crypto';

// DER tags of the few ASN.1 types an X.509 certificate needs
const BOOLEAN = 0x01;
const INTEGER = 0x02;
const BIT_STRING = 0x03;
const OCTET_STRING = 0x04;
const NULL = 0x05;
const OBJECT_IDENTIFIER = 0x06;
const UTF8_STRING = 0x0c;
const UTC_TIME = 0x17;
const SEQUENCE = 0x30;
const SET = 0x31;
const EXPLICIT_VERSION = 0xa0;
const EXPLICIT_EXTENSIONS = 0xa3;
const SHORT_LENGTH_LIMIT = 0x80;
const BASE_128 = 0x80;
const X509_VERSION_3 = 2;
const RSA_KEY_BITS = 2048;
const VALID_DAYS = 365;
const DAY_MS = 86_400_000;
const PEM_LINE_LENGTH = 64;

const SHA256_WITH_RSA = '1.2.840.113549.1.1.11';
const COMMON_NAME = '2.5.4.3';
const BASIC_CONSTRAINTS = '2.5.29.19';

function encodeLength(length: number): Buffer {
  if (length < SHORT_LENGTH_LIMIT) return Buffer.from([length]);
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest >>= 8) bytes.unshift(rest & 0xff);
  return Buffer.from([SHORT_LENGTH_LIMIT | bytes.length, ...bytes]);
}

function tlv(tag: number, ...contents: Buffer[]): Buffer {
  const content = Buffer.concat(contents);
  return Buffer.concat([Buffer.from([tag]), encodeLength(content.length), content]);
}

function oid(dotted: string): Buffer {
  const [first = 0, second = 0, ...rest] = dotted.split('.').map(Number);
  const bytes = [first * 40 + second];
  for (const arc of rest) {
    const groups: number[] = [];
    for (let value = arc; ; value = Math.floor(value / BASE_128)) {
      groups.unshift(value % BASE_128);
      if (value < BASE_128) break;
    }
    bytes.push(
      ...groups.map((group, index) => (index < groups.length - 1 ? group | BASE_128 : group)),
    );
  }
  return tlv(OBJECT_IDENTIFIER, Buffer.from(bytes));
}

function integer(value: number): Buffer {
  return tlv(INTEGER, Buffer.from([value]));
}

function utcTime(date: Date): Buffer {
  const text = date.toISOString().replace(/[-:T]/g, '').slice(2, 14);
  return tlv(UTC_TIME, Buffer.from(`${text}Z`, 'ascii'));
}

function name(commonName: string): Buffer {
  return tlv(
    SEQUENCE,
    tlv(SET, tlv(SEQUENCE, oid(COMMON_NAME), tlv(UTF8_STRING, Buffer.from(commonName)))),
  );
}

/**
 * A self-signed CA certificate in PEM, built with node:crypto alone, for live tests that need a
 * CA bundle (trust stores). The private key is thrown away.
 */
export function createTestCaCertificate(commonName: string, now = new Date()): string {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: RSA_KEY_BITS });
  const signatureAlgorithm = tlv(SEQUENCE, oid(SHA256_WITH_RSA), tlv(NULL));
  const caExtension = tlv(
    SEQUENCE,
    oid(BASIC_CONSTRAINTS),
    tlv(BOOLEAN, Buffer.from([0xff])),
    tlv(OCTET_STRING, tlv(SEQUENCE, tlv(BOOLEAN, Buffer.from([0xff])))),
  );
  const certificateInfo = tlv(
    SEQUENCE,
    tlv(EXPLICIT_VERSION, integer(X509_VERSION_3)),
    integer(1),
    signatureAlgorithm,
    name(commonName),
    tlv(SEQUENCE, utcTime(now), utcTime(new Date(now.getTime() + VALID_DAYS * DAY_MS))),
    name(commonName),
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(EXPLICIT_EXTENSIONS, tlv(SEQUENCE, caExtension)),
  );
  const signature = sign('sha256', certificateInfo, privateKey);
  const certificate = tlv(
    SEQUENCE,
    certificateInfo,
    signatureAlgorithm,
    tlv(BIT_STRING, Buffer.from([0]), signature),
  );
  const lines = certificate.toString('base64').match(new RegExp(`.{1,${PEM_LINE_LENGTH}}`, 'g'));
  return `-----BEGIN CERTIFICATE-----\n${(lines ?? []).join('\n')}\n-----END CERTIFICATE-----\n`;
}
