import crypto from 'node:crypto';
import { awsError } from '../kms-common.js';

/**
 * Playground wraps the key material itself with the key's import parameters, where the console
 * has the user download the wrapping key and wrap the material with OpenSSL. Symmetric and HMAC
 * material fits in RSA-OAEP; private keys are too long, so they take the two-layer
 * RSA_AES_KEY_WRAP (an AES-256 key wraps the material with AES-KWP, RSA-OAEP wraps that key).
 */
export type WrappingAlgorithm = 'RSAES_OAEP_SHA_256' | 'RSA_AES_KEY_WRAP_SHA_256';
export const WRAPPING_KEY_SPEC = 'RSA_4096';

const SYMMETRIC_MATERIAL_BYTES = 32;
const AES_KEY_BYTES = 32;
// RFC 5649's alternative initial value for AES key wrap with padding
const AES_KWP_IV = Buffer.from('A65959A6', 'hex');
const HMAC_MATERIAL_BYTES: Record<string, { min: number; max: number }> = {
  HMAC_224: { min: 28, max: 64 },
  HMAC_256: { min: 32, max: 64 },
  HMAC_384: { min: 48, max: 128 },
  HMAC_512: { min: 64, max: 128 },
};
const RSA_MODULUS_BITS: Record<string, number> = {
  RSA_2048: 2048,
  RSA_3072: 3072,
  RSA_4096: 4096,
};
const EC_CURVES: Record<string, string> = {
  ECC_NIST_P256: 'prime256v1',
  ECC_NIST_P384: 'secp384r1',
  ECC_NIST_P521: 'secp521r1',
  ECC_SECG_P256K1: 'secp256k1',
};

export interface PreparedKeyMaterial {
  bytes: Buffer;
  wrappingAlgorithm: WrappingAlgorithm;
}

function invalid(message: string): Error {
  return awsError('ValidationException', message);
}

function bytesText(count: number): string {
  return `${count} ${count === 1 ? 'byte' : 'bytes'}`;
}

/** A private key file in PEM or DER (PKCS #8 or the algorithm's own format). */
function readPrivateKey(material: Buffer): crypto.KeyObject {
  const text = material.toString('utf8');
  try {
    if (text.includes('-----BEGIN')) return crypto.createPrivateKey(text);
    try {
      return crypto.createPrivateKey({ key: material, format: 'der', type: 'pkcs8' });
    } catch {
      return crypto.createPrivateKey({ key: material, format: 'der', type: 'pkcs1' });
    }
  } catch {
    throw invalid('The file is not a private key in PEM or DER format.');
  }
}

function preparePrivateKey(keySpec: string, material: Buffer): Buffer {
  const privateKey = readPrivateKey(material);
  const details = privateKey.asymmetricKeyDetails ?? {};
  const modulusBits = RSA_MODULUS_BITS[keySpec];
  if (modulusBits !== undefined) {
    if (privateKey.asymmetricKeyType !== 'rsa' || details.modulusLength !== modulusBits) {
      throw invalid(`The file must hold an RSA private key of ${modulusBits} bits.`);
    }
  } else {
    const curve = EC_CURVES[keySpec];
    if (privateKey.asymmetricKeyType !== 'ec' || details.namedCurve !== curve) {
      throw invalid(`The file must hold an elliptic curve private key on ${keySpec}.`);
    }
  }
  return Buffer.from(privateKey.export({ format: 'der', type: 'pkcs8' }));
}

/** Checks the material against the key spec, as KMS would, with a plain message. */
export function prepareKeyMaterial(keySpec: string, material: Buffer): PreparedKeyMaterial {
  if (keySpec === 'SYMMETRIC_DEFAULT') {
    if (material.length !== SYMMETRIC_MATERIAL_BYTES) {
      throw invalid(
        `Symmetric key material must be 256 bits (32 bytes). This file has ${bytesText(material.length)}.`,
      );
    }
    return { bytes: material, wrappingAlgorithm: 'RSAES_OAEP_SHA_256' };
  }
  const hmacRange = HMAC_MATERIAL_BYTES[keySpec];
  if (hmacRange !== undefined) {
    if (material.length < hmacRange.min || material.length > hmacRange.max) {
      throw invalid(
        `${keySpec} key material must be ${hmacRange.min}-${hmacRange.max} bytes. This file has ${bytesText(material.length)}.`,
      );
    }
    return { bytes: material, wrappingAlgorithm: 'RSAES_OAEP_SHA_256' };
  }
  if (RSA_MODULUS_BITS[keySpec] !== undefined || EC_CURVES[keySpec] !== undefined) {
    return {
      bytes: preparePrivateKey(keySpec, material),
      wrappingAlgorithm: 'RSA_AES_KEY_WRAP_SHA_256',
    };
  }
  throw invalid(`Key material of ${keySpec} keys cannot be imported.`);
}

/** Encrypts the material under the wrapping public key (DER SubjectPublicKeyInfo). */
export function wrapKeyMaterial(
  wrappingPublicKey: Uint8Array,
  material: PreparedKeyMaterial,
): Buffer {
  const key = crypto.createPublicKey({
    key: Buffer.from(wrappingPublicKey),
    format: 'der',
    type: 'spki',
  });
  const oaep = { key, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
  if (material.wrappingAlgorithm === 'RSAES_OAEP_SHA_256') {
    return crypto.publicEncrypt(oaep, material.bytes);
  }
  const aesKey = crypto.randomBytes(AES_KEY_BYTES);
  const cipher = crypto.createCipheriv('id-aes256-wrap-pad', aesKey, AES_KWP_IV);
  const wrappedMaterial = Buffer.concat([cipher.update(material.bytes), cipher.final()]);
  return Buffer.concat([crypto.publicEncrypt(oaep, aesKey), wrappedMaterial]);
}
