/**
 * The shape checks of apps/api/src/services/shared/pem.ts, so a form can say what is wrong before
 * the request. The API also parses the key or certificate and sends only its re-encoding.
 */
const PEM_BLOCK = /^-----BEGIN ([A-Z0-9 ]+)-----\r?\n(?:[A-Za-z0-9+/=]+\r?\n)+-----END \1-----$/;
const PRIVATE_KEY_LABELS = new Set(['PRIVATE KEY', 'RSA PRIVATE KEY', 'EC PRIVATE KEY']);
const PUBLIC_KEY_LABELS = new Set(['PUBLIC KEY', 'RSA PUBLIC KEY']);
const OPENSSH_KEY =
  /^(?:ssh-rsa|ssh-ed25519|ecdsa-sha2-nistp(?:256|384|521)) [A-Za-z0-9+/]+={0,2}(?: [^\r\n]*)?$/;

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
function singlePemLabel(text: string): string | null {
  return PEM_BLOCK.exec(text.trim())?.[1] ?? null;
}

export function certificateError(text: string): string | undefined {
  return singlePemLabel(text) === 'CERTIFICATE' ? undefined : PEM_MESSAGES.certificate;
}

const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[^-]*-----END CERTIFICATE-----/g;

/** Checks one or more certificates, as in the chain that comes with a server certificate. */
export function certificateChainError(text: string): string | undefined {
  const blocks = text.match(CERTIFICATE_BLOCK) ?? [];
  const isChain =
    blocks.length > 0 &&
    text.replace(CERTIFICATE_BLOCK, '').trim() === '' &&
    blocks.every((block) => certificateError(block) === undefined);
  return isChain ? undefined : PEM_MESSAGES.certificateChain;
}

export function privateKeyError(text: string): string | undefined {
  return PRIVATE_KEY_LABELS.has(singlePemLabel(text) ?? '') ? undefined : PEM_MESSAGES.privateKey;
}

export function sshPublicKeyError(text: string): string | undefined {
  const isPemKey = PUBLIC_KEY_LABELS.has(singlePemLabel(text) ?? '');
  return isPemKey || OPENSSH_KEY.test(text.trim()) ? undefined : PEM_MESSAGES.sshPublicKey;
}
