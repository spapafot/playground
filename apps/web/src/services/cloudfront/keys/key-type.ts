export const UNKNOWN_KEY_TYPE = 'Unknown';
export const RSA_KEY_TYPE = 'RSA 2048';
export const ECDSA_KEY_TYPE = 'ECDSA P-256';

const PEM_PATTERN = /^-----BEGIN PUBLIC KEY-----([\s\S]+)-----END PUBLIC KEY-----$/;

/**
 * How each kind begins in Base64, and how long it is. Every key of a kind has the same first bytes:
 * they name the algorithm, and for RSA the length, or for ECDSA the curve.
 */
const KINDS = [
  { type: RSA_KEY_TYPE, start: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA', length: 392 },
  { type: ECDSA_KEY_TYPE, start: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE', length: 124 },
];

/** The two kinds that CloudFront takes, or "Unknown" for every other text. */
export function keyTypeOf(encodedKey: string): string {
  const content = PEM_PATTERN.exec(encodedKey.trim())?.[1]?.replace(/\s/g, '') ?? '';
  if (!/^[A-Za-z0-9+/]+=*$/.test(content)) return UNKNOWN_KEY_TYPE;
  return (
    KINDS.find(({ start, length }) => content.startsWith(start) && content.length === length)
      ?.type ?? UNKNOWN_KEY_TYPE
  );
}
