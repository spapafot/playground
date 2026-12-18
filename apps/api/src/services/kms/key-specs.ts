/**
 * The key specs Playground's create wizard offers, by key usage. They are the console's choices
 * in us-east-1, less ML-DSA (the emulator creates those keys but answers 501 for their public key
 * and for Sign) and SM2 (China Regions only).
 */
export const KEY_USAGES = [
  'ENCRYPT_DECRYPT',
  'SIGN_VERIFY',
  'GENERATE_VERIFY_MAC',
  'KEY_AGREEMENT',
  'ENCAPSULATE_DECAPSULATE',
] as const;
export type KeyUsageChoice = (typeof KEY_USAGES)[number];

export const KEY_SPECS = [
  'SYMMETRIC_DEFAULT',
  'RSA_2048',
  'RSA_3072',
  'RSA_4096',
  'ECC_NIST_P256',
  'ECC_NIST_P384',
  'ECC_NIST_P521',
  'ECC_SECG_P256K1',
  'ECC_NIST_EDWARDS25519',
  'HMAC_224',
  'HMAC_256',
  'HMAC_384',
  'HMAC_512',
  'ML_KEM_512',
  'ML_KEM_768',
  'ML_KEM_1024',
] as const;
export type KeySpecChoice = (typeof KEY_SPECS)[number];

export const ORIGINS = ['AWS_KMS', 'EXTERNAL'] as const;
export type OriginChoice = (typeof ORIGINS)[number];

const RSA_SPECS = ['RSA_2048', 'RSA_3072', 'RSA_4096'] as const;
const NIST_CURVE_SPECS = ['ECC_NIST_P256', 'ECC_NIST_P384', 'ECC_NIST_P521'] as const;

export const KEY_SPECS_BY_USAGE: Record<KeyUsageChoice, readonly KeySpecChoice[]> = {
  ENCRYPT_DECRYPT: ['SYMMETRIC_DEFAULT', ...RSA_SPECS],
  SIGN_VERIFY: [...RSA_SPECS, ...NIST_CURVE_SPECS, 'ECC_SECG_P256K1', 'ECC_NIST_EDWARDS25519'],
  GENERATE_VERIFY_MAC: ['HMAC_224', 'HMAC_256', 'HMAC_384', 'HMAC_512'],
  KEY_AGREEMENT: [...NIST_CURVE_SPECS],
  ENCAPSULATE_DECAPSULATE: ['ML_KEM_512', 'ML_KEM_768', 'ML_KEM_1024'],
};

// KMS imports symmetric, HMAC, RSA and ECC key material; Playground leaves Ed25519 and ML-KEM
// imports out
const IMPORTABLE_SPECS: ReadonlySet<string> = new Set<KeySpecChoice>([
  'SYMMETRIC_DEFAULT',
  ...RSA_SPECS,
  ...NIST_CURVE_SPECS,
  'ECC_SECG_P256K1',
  'HMAC_224',
  'HMAC_256',
  'HMAC_384',
  'HMAC_512',
]);

export function isCompatibleSpec(keyUsage: KeyUsageChoice, keySpec: KeySpecChoice): boolean {
  return KEY_SPECS_BY_USAGE[keyUsage].includes(keySpec);
}

export function isImportableSpec(keySpec: string): boolean {
  return IMPORTABLE_SPECS.has(keySpec);
}
