import { createPrivateKey, generateKeyPairSync, type KeyObject, sign } from 'node:crypto';

// DER tags of the few ASN.1 types a self-signed X.509 certificate needs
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
const VALID_DAYS = 30;
const DAY_MS = 86_400_000;
// Starts an hour early, in case the emulator's clock runs behind this machine's
const BACKDATE_MS = 3_600_000;
const PEM_LINE_LENGTH = 64;

const SHA256_WITH_RSA = '1.2.840.113549.1.1.11';
const COMMON_NAME = '2.5.4.3';
const BASIC_CONSTRAINTS = '2.5.29.19';
const EXTENDED_KEY_USAGE = '2.5.29.37';
const CLIENT_AUTH = '1.3.6.1.5.5.7.3.2';
const AUTHORITY_SERIAL = 1;
const CLIENT_SERIAL = 2;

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

function toPem(label: string, der: Buffer): string {
  const lines = der.toString('base64').match(new RegExp(`.{1,${PEM_LINE_LENGTH}}`, 'g'));
  return `-----BEGIN ${label}-----\n${(lines ?? []).join('\n')}\n-----END ${label}-----\n`;
}

export interface TestDomainCertificate {
  commonName: string;
  certificate: string;
  privateKey: string;
}

interface CertificateFields {
  subject: string;
  serial: number;
  /** The signer's name and key; none for a self-signed certificate. */
  issuer?: { commonName: string; privateKey: KeyObject };
  extension: Buffer;
  now: Date;
}

function buildCertificate(fields: CertificateFields): TestDomainCertificate {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: RSA_KEY_BITS });
  const signatureAlgorithm = tlv(SEQUENCE, oid(SHA256_WITH_RSA), tlv(NULL));
  const { now } = fields;
  const certificateInfo = tlv(
    SEQUENCE,
    tlv(EXPLICIT_VERSION, tlv(INTEGER, Buffer.from([X509_VERSION_3]))),
    tlv(INTEGER, Buffer.from([fields.serial])),
    signatureAlgorithm,
    name(fields.issuer?.commonName ?? fields.subject),
    tlv(
      SEQUENCE,
      utcTime(new Date(now.getTime() - BACKDATE_MS)),
      utcTime(new Date(now.getTime() + VALID_DAYS * DAY_MS)),
    ),
    name(fields.subject),
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(EXPLICIT_EXTENSIONS, tlv(SEQUENCE, fields.extension)),
  );
  const signature = sign('sha256', certificateInfo, fields.issuer?.privateKey ?? privateKey);
  const certificate = tlv(
    SEQUENCE,
    certificateInfo,
    signatureAlgorithm,
    tlv(BIT_STRING, Buffer.from([0]), signature),
  );
  return {
    commonName: fields.subject,
    certificate: toPem('CERTIFICATE', certificate),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
}

/**
 * A self-signed certificate for one host name with its private key, both in PEM, for live tests
 * that import it into ACM (an imported certificate is issued at once) and then call a custom domain
 * name served with it. Clients trust the certificate itself; Node.js checks the name against the
 * common name when there is no subject alternative name. It is also a certificate authority, so
 * it can sign client certificates for a mutual TLS truststore.
 */
export function createTestDomainCertificate(
  commonName: string,
  now = new Date(),
): TestDomainCertificate {
  const caExtension = tlv(
    SEQUENCE,
    oid(BASIC_CONSTRAINTS),
    tlv(BOOLEAN, Buffer.from([0xff])),
    tlv(OCTET_STRING, tlv(SEQUENCE, tlv(BOOLEAN, Buffer.from([0xff])))),
  );
  return buildCertificate({
    subject: commonName,
    serial: AUTHORITY_SERIAL,
    extension: caExtension,
    now,
  });
}

/** A client certificate that the given authority signed, as a mutual TLS caller presents. */
export function createTestClientCertificate(
  commonName: string,
  authority: TestDomainCertificate,
  now = new Date(),
): TestDomainCertificate {
  const clientAuthExtension = tlv(
    SEQUENCE,
    oid(EXTENDED_KEY_USAGE),
    tlv(OCTET_STRING, tlv(SEQUENCE, oid(CLIENT_AUTH))),
  );
  return buildCertificate({
    subject: commonName,
    serial: CLIENT_SERIAL,
    issuer: {
      commonName: authority.commonName,
      privateKey: createPrivateKey(authority.privateKey),
    },
    extension: clientAuthExtension,
    now,
  });
}
