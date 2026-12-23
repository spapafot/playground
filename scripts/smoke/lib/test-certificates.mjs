// Certificates and revocation lists for the smoke scripts, built with node:crypto and a minimal DER
// encoder. apps/api/src/services/ec2/trust-stores/test-ca-certificate.ts is the typed twin.
import { Buffer } from 'node:buffer';
import { generateKeyPairSync, sign } from 'node:crypto';

const DAY_MS = 86_400_000;

function tlv(tag, ...contents) {
  const content = Buffer.concat(contents);
  const length =
    content.length < 0x80
      ? Buffer.from([content.length])
      : Buffer.from([0x82, content.length >> 8, content.length & 0xff]);
  return Buffer.concat([Buffer.from([tag]), length, content]);
}

function oid(dotted) {
  const [first, second, ...rest] = dotted.split('.').map(Number);
  const bytes = [first * 40 + second];
  for (const arc of rest) {
    const groups = [];
    for (let value = arc; ; value = Math.floor(value / 0x80)) {
      groups.unshift(value % 0x80);
      if (value < 0x80) break;
    }
    bytes.push(...groups.map((group, index) => (index < groups.length - 1 ? group | 0x80 : group)));
  }
  return tlv(0x06, Buffer.from(bytes));
}

const SHA256_WITH_RSA = tlv(0x30, oid('1.2.840.113549.1.1.11'), tlv(0x05));

function distinguishedName(commonName) {
  return tlv(0x30, tlv(0x31, tlv(0x30, oid('2.5.4.3'), tlv(0x0c, Buffer.from(commonName)))));
}

function utcTime(date) {
  const digits = date.toISOString().replace(/[-:T]/g, '').slice(2, 14);
  return tlv(0x17, Buffer.from(`${digits}Z`));
}

/** The signed form that certificates and revocation lists share. */
function signed(info, privateKey) {
  const signature = sign('sha256', info, privateKey);
  return tlv(0x30, info, SHA256_WITH_RSA, tlv(0x03, Buffer.from([0]), signature));
}

function toPem(label, der) {
  const lines = der.toString('base64').match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

/** A self-signed CA certificate, which can also serve a listener, with its private key. */
export function createCaCertificate(commonName) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const name = distinguishedName(commonName);
  const now = new Date();
  const info = tlv(
    0x30,
    tlv(0xa0, tlv(0x02, Buffer.from([2]))),
    tlv(0x02, Buffer.from([1])),
    SHA256_WITH_RSA,
    name,
    tlv(0x30, utcTime(now), utcTime(new Date(now.getTime() + DAY_MS))),
    name,
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(
      0xa3,
      tlv(
        0x30,
        tlv(
          0x30,
          oid('2.5.29.19'),
          tlv(0x01, Buffer.from([0xff])),
          tlv(0x04, tlv(0x30, tlv(0x01, Buffer.from([0xff])))),
        ),
      ),
    ),
  );
  return {
    certificate: toPem('CERTIFICATE', signed(info, privateKey)),
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
}

/** The revocation list of a CA from createCaCertificate, with serial numbers below 128. */
export function createRevocationList(commonName, privateKey, revokedSerials) {
  const now = new Date();
  const info = tlv(
    0x30,
    tlv(0x02, Buffer.from([1])),
    SHA256_WITH_RSA,
    distinguishedName(commonName),
    utcTime(now),
    utcTime(new Date(now.getTime() + DAY_MS)),
    tlv(
      0x30,
      ...revokedSerials.map((serial) => tlv(0x30, tlv(0x02, Buffer.from([serial])), utcTime(now))),
    ),
  );
  return toPem('X509 CRL', signed(info, privateKey));
}
