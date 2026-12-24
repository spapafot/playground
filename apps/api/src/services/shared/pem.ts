import { createPrivateKey, createPublicKey, type webcrypto, X509Certificate } from 'node:crypto';
import { z } from 'zod';

/**
 * The emulator hangs on a malformed certificate, so no key or certificate text a user typed or
 * uploaded reaches it. Each body must be exactly one PEM block with nothing but whitespace
 * around it; Node parses it, and the emulator gets Node's re-encoding, never the original text.
 */
const PEM_BLOCK = /^-----BEGIN ([A-Z0-9 ]+)-----\r?\n((?:[A-Za-z0-9+/=]+\r?\n)+)-----END \1-----$/;
const CERTIFICATE_LABEL = 'CERTIFICATE';
const PUBLIC_KEY_LABELS = new Set(['PUBLIC KEY', 'RSA PUBLIC KEY']);
// "ENCRYPTED PRIVATE KEY" is left out: Playground has no passphrase to open it with
const PRIVATE_KEY_LABELS = new Set(['PRIVATE KEY', 'RSA PRIVATE KEY', 'EC PRIVATE KEY']);
/** ssh-rsa and the other one-line OpenSSH formats IAM takes: "<type> <base64 blob> [comment]". */
const OPENSSH_KEY =
  /^(ssh-rsa|ssh-ed25519|ecdsa-sha2-nistp(?:256|384|521)) ([A-Za-z0-9+/]+={0,2})(?: [^\r\n]*)?$/;
const SSH_LENGTH_BYTES = 4;

export const PEM_MESSAGES = {
  certificate:
    'Enter one PEM-encoded X.509 certificate, from -----BEGIN CERTIFICATE----- to -----END CERTIFICATE-----, with nothing else.',
  certificateChain:
    'Enter only PEM-encoded X.509 certificates, each from -----BEGIN CERTIFICATE----- to -----END CERTIFICATE-----.',
  privateKey:
    'Choose a file with one unencrypted PEM private key, from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----, with nothing else.',
  sshPublicKey:
    'Enter one SSH public key: a single ssh-rsa line, or one PEM block from -----BEGIN PUBLIC KEY----- to -----END PUBLIC KEY-----.',
} as const;

/** The label of the only PEM block in the text, or null when it holds anything else. */
export function singlePemLabel(text: string): string | null {
  return PEM_BLOCK.exec(text.trim())?.[1] ?? null;
}

function parseOrNull<T>(parse: () => T): T | null {
  try {
    return parse();
  } catch {
    return null;
  }
}

/** The certificate as Node re-encodes it, or null when the text is not one X.509 certificate. */
export function toCertificatePem(text: string): string | null {
  if (singlePemLabel(text) !== CERTIFICATE_LABEL) return null;
  return parseOrNull(() => new X509Certificate(text.trim()).toString());
}

const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[^-]*-----END CERTIFICATE-----/g;

/**
 * One or more certificates as Node re-encodes them, in the order given, or null when the text
 * holds anything besides them. For the certificate chain that comes with a server certificate.
 */
export function toCertificateChainPem(text: string): string | null {
  const blocks = text.match(CERTIFICATE_BLOCK) ?? [];
  if (blocks.length === 0 || text.replace(CERTIFICATE_BLOCK, '').trim() !== '') return null;
  const certificates = blocks.map(toCertificatePem);
  return certificates.includes(null) ? null : certificates.join('');
}

/** The key re-exported as PKCS#8 PEM, or null when the text is not one private key. */
export function toPrivateKeyPem(text: string): string | null {
  const label = singlePemLabel(text);
  if (label === null || !PRIVATE_KEY_LABELS.has(label)) return null;
  return parseOrNull(() =>
    createPrivateKey(text.trim()).export({ type: 'pkcs8', format: 'pem' }).toString(),
  );
}

/** Whether both PEM texts, already checked by the functions above, belong together. */
export function isKeyOfCertificate(privateKeyPem: string, certificatePem: string): boolean {
  return new X509Certificate(certificatePem).checkPrivateKey(createPrivateKey(privateKeyPem));
}

/** The length-prefixed fields of an OpenSSH key blob, or null when the blob is cut off. */
function readSshFields(blob: Buffer): Buffer[] | null {
  const fields: Buffer[] = [];
  let offset = 0;
  while (offset < blob.length) {
    if (offset + SSH_LENGTH_BYTES > blob.length) return null;
    const length = blob.readUInt32BE(offset);
    offset += SSH_LENGTH_BYTES;
    if (offset + length > blob.length) return null;
    fields.push(blob.subarray(offset, offset + length));
    offset += length;
  }
  return fields;
}

const EC_CURVES: Record<string, string> = {
  nistp256: 'P-256',
  nistp384: 'P-384',
  nistp521: 'P-521',
};
/** An uncompressed EC point starts with 0x04, then X and Y of equal length. */
const UNCOMPRESSED_POINT = 0x04;

function base64Url(bytes: Buffer): string {
  return bytes.toString('base64url');
}

/** SSH mpints carry a leading zero byte when the top bit is set; JWK leaves it out. */
function unsignedBase64Url(mpint: Buffer): string {
  let start = 0;
  while (start < mpint.length - 1 && mpint[start] === 0) start += 1;
  return base64Url(mpint.subarray(start));
}

/** The public key inside an OpenSSH blob as a JWK Node can check, or null. */
function sshBlobToJwk(keyType: string, fields: Buffer[]): webcrypto.JsonWebKey | null {
  const [type, first, second, ...rest] = fields;
  if (type?.toString('latin1') !== keyType || rest.length > 0) return null;
  if (keyType === 'ssh-rsa' && first && second) {
    return { kty: 'RSA', e: unsignedBase64Url(first), n: unsignedBase64Url(second) };
  }
  if (keyType === 'ssh-ed25519' && first && !second) {
    return { kty: 'OKP', crv: 'Ed25519', x: base64Url(first) };
  }
  const curve = EC_CURVES[first?.toString('latin1') ?? ''];
  if (keyType.startsWith('ecdsa-') && curve && second?.[0] === UNCOMPRESSED_POINT) {
    const coordinateLength = (second.length - 1) / 2;
    return {
      kty: 'EC',
      crv: curve,
      x: base64Url(second.subarray(1, 1 + coordinateLength)),
      y: base64Url(second.subarray(1 + coordinateLength)),
    };
  }
  return null;
}

/**
 * An SSH public key rebuilt from its parts: a PEM key re-exported as SPKI, or an OpenSSH line
 * whose key Node accepts, re-encoded from its decoded blob (IAM drops the comment anyway).
 * Null for anything else.
 */
export function toSshPublicKey(text: string): string | null {
  const trimmed = text.trim();
  const label = singlePemLabel(trimmed);
  if (label !== null) {
    if (!PUBLIC_KEY_LABELS.has(label)) return null;
    return parseOrNull(() =>
      createPublicKey(trimmed).export({ type: 'spki', format: 'pem' }).toString(),
    );
  }
  const match = OPENSSH_KEY.exec(trimmed);
  if (!match) return null;
  const [, keyType = '', encodedBlob = ''] = match;
  const blob = Buffer.from(encodedBlob, 'base64');
  const fields = readSshFields(blob);
  const jwk = fields && sshBlobToJwk(keyType, fields);
  if (!jwk || parseOrNull(() => createPublicKey({ key: jwk, format: 'jwk' })) === null) return null;
  return `${keyType} ${blob.toString('base64')}`;
}

/** A request field that is checked with one of the functions above and replaced by its result. */
export function reencodedPemField(
  reencode: (text: string) => string | null,
  message: string,
  maxLength: number,
) {
  return z
    .string()
    .max(maxLength)
    .transform((text, context) => {
      const reencoded = reencode(text);
      if (reencoded === null) {
        context.addIssue({ code: 'custom', message });
        return z.NEVER;
      }
      return reencoded;
    });
}
