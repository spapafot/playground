/**
 * The create wizard's step 1 choices. The key specs are the console's in us-east-1, less ML-DSA
 * (the emulator creates those keys but cannot return their public key or sign with them) and
 * SM2 (China Regions only). The API checks the same pairs.
 */
export type KeyType = 'symmetric' | 'asymmetric';
export type KeyOrigin = 'AWS_KMS' | 'EXTERNAL';

export const SYMMETRIC_KEY_SPEC = 'SYMMETRIC_DEFAULT';

export interface KeyUsageOption {
  value: string;
  label: string;
  description: string;
}

const ENCRYPT_DECRYPT: KeyUsageOption = {
  value: 'ENCRYPT_DECRYPT',
  label: 'Encrypt and decrypt',
  description: 'Use the key only to encrypt and decrypt data.',
};

export const KEY_USAGE_OPTIONS: Record<KeyType, readonly KeyUsageOption[]> = {
  symmetric: [
    ENCRYPT_DECRYPT,
    {
      value: 'GENERATE_VERIFY_MAC',
      label: 'Generate and verify MAC',
      description:
        'Use the key only to generate and verify hash-based message authentication codes (HMAC).',
    },
  ],
  asymmetric: [
    { ...ENCRYPT_DECRYPT, description: 'Key pairs for public key encryption.' },
    {
      value: 'SIGN_VERIFY',
      label: 'Sign and verify',
      description:
        'Key pairs for digital signing. Uses the private key for signing and the public key for verification.',
    },
    {
      value: 'KEY_AGREEMENT',
      label: 'Key agreement',
      description: 'Key pairs for deriving shared secrets.',
    },
    {
      value: 'ENCAPSULATE_DECAPSULATE',
      label: 'Encapsulate and decapsulate',
      description: 'Key pairs for encapsulating/decapsulating shared secrets.',
    },
  ],
};

const RSA_SPECS = ['RSA_2048', 'RSA_3072', 'RSA_4096'];
const NIST_CURVE_SPECS = ['ECC_NIST_P256', 'ECC_NIST_P384', 'ECC_NIST_P521'];
const HMAC_SPECS = ['HMAC_224', 'HMAC_256', 'HMAC_384', 'HMAC_512'];

/** The key specs to choose from; symmetric encryption keys have the one spec, so none is shown. */
export function keySpecsFor(keyType: KeyType, keyUsage: string | null): readonly string[] {
  if (keyType === 'symmetric') {
    return keyUsage === 'GENERATE_VERIFY_MAC' ? HMAC_SPECS : [];
  }
  switch (keyUsage) {
    case 'ENCRYPT_DECRYPT':
      return RSA_SPECS;
    case 'SIGN_VERIFY':
      return [...RSA_SPECS, ...NIST_CURVE_SPECS, 'ECC_SECG_P256K1', 'ECC_NIST_EDWARDS25519'];
    case 'KEY_AGREEMENT':
      return NIST_CURVE_SPECS;
    case 'ENCAPSULATE_DECAPSULATE':
      return ['ML_KEM_512', 'ML_KEM_768', 'ML_KEM_1024'];
    default:
      return [];
  }
}

const IMPORTABLE_SPECS = new Set([
  SYMMETRIC_KEY_SPEC,
  ...RSA_SPECS,
  ...NIST_CURVE_SPECS,
  'ECC_SECG_P256K1',
  ...HMAC_SPECS,
]);

/** Playground imports symmetric, HMAC, RSA and ECC key material, not Ed25519 or ML-KEM. */
export function isImportableSpec(keySpec: string): boolean {
  return IMPORTABLE_SPECS.has(keySpec);
}

export function isAsymmetricSpec(keySpec: string): boolean {
  return keySpec !== SYMMETRIC_KEY_SPEC && !keySpec.startsWith('HMAC_');
}

/** The key material a key spec takes, for the import dialog's constraint text. */
export function keyMaterialHint(keySpec: string): string {
  if (keySpec === SYMMETRIC_KEY_SPEC) {
    return 'A binary file of 256 bits (32 bytes), for example from: openssl rand -out PlaintextKeyMaterial.bin 32';
  }
  if (keySpec.startsWith('HMAC_')) {
    const bits = keySpec.slice('HMAC_'.length);
    return `A binary file of at least ${bits} bits, for example from: openssl rand -out PlaintextKeyMaterial.bin 64`;
  }
  return `The ${keySpec} private key, in PEM or DER format.`;
}
