/**
 * Decrypts the administrator password of a Windows instance with the key pair's private key.
 * EC2 encrypts it with RSA PKCS#1 v1.5, which Web Crypto cannot decrypt, so the few steps are
 * here. The key stays in the browser: nothing in this file sends it anywhere.
 */

const PEM_PATTERN = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/;
const PKCS1_LABEL = 'RSA PRIVATE KEY';
const PKCS8_LABEL = 'PRIVATE KEY';
const ENCRYPTED_PEM_HEADER = 'Proc-Type:';

const DER_INTEGER = 0x02;
const DER_OCTET_STRING = 0x04;
const DER_SEQUENCE = 0x30;
/** A length byte with this bit set gives the number of length bytes that follow. */
const DER_LONG_LENGTH_FLAG = 0x80;
const BITS_PER_BYTE = 8n;
const HEX_RADIX = 16;
const HEX_DIGITS_PER_BYTE = 2;

/** The block is 00 02, at least eight random bytes, 00, then the password. */
const PADDING_START = [0x00, 0x02] as const;
const MIN_PADDING_BYTES = 8;

export const PRIVATE_KEY_FORMAT_ERROR =
  'Enter the private key contents, from "-----BEGIN RSA PRIVATE KEY-----" to the end line.';
export const PRIVATE_KEY_UNSUPPORTED_ERROR =
  'Only RSA private keys in the .pem format work. This key has another type or a passphrase.';
export const PRIVATE_KEY_MISMATCH_ERROR =
  'The private key does not match the key pair of this instance.';

interface RsaPrivateKey {
  modulus: bigint;
  prime1: bigint;
  prime2: bigint;
  exponent1: bigint;
  exponent2: bigint;
  coefficient: bigint;
}

function decodeBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text.replace(/\s/g, '')), (character) => character.charCodeAt(0));
}

function toBigInt(bytes: Uint8Array): bigint {
  return bytes.reduce((value, byte) => (value << BITS_PER_BYTE) | BigInt(byte), 0n);
}

function toBytes(value: bigint, length: number): Uint8Array {
  const hex = value.toString(HEX_RADIX).padStart(length * HEX_DIGITS_PER_BYTE, '0');
  return Uint8Array.from({ length }, (_item, index) =>
    parseInt(hex.slice(index * HEX_DIGITS_PER_BYTE, (index + 1) * HEX_DIGITS_PER_BYTE), HEX_RADIX),
  );
}

/** Reads DER elements one after the other; each read checks the tag it expects. */
class DerReader {
  private position = 0;

  constructor(private readonly bytes: Uint8Array) {}

  read(tag: number): Uint8Array {
    if (this.nextByte() !== tag) throw new Error(PRIVATE_KEY_UNSUPPORTED_ERROR);
    let length = this.nextByte();
    if (length & DER_LONG_LENGTH_FLAG) {
      const lengthBytes = this.take(length & ~DER_LONG_LENGTH_FLAG);
      length = Number(toBigInt(lengthBytes));
    }
    return this.take(length);
  }

  readInteger(): bigint {
    return toBigInt(this.read(DER_INTEGER));
  }

  private nextByte(): number {
    return this.take(1)[0] ?? 0;
  }

  private take(length: number): Uint8Array {
    const end = this.position + length;
    if (end > this.bytes.length) throw new Error(PRIVATE_KEY_FORMAT_ERROR);
    const taken = this.bytes.slice(this.position, end);
    this.position = end;
    return taken;
  }
}

function parsePkcs1(der: Uint8Array): RsaPrivateKey {
  const key = new DerReader(new DerReader(der).read(DER_SEQUENCE));
  key.readInteger(); // version
  const modulus = key.readInteger();
  key.readInteger(); // public exponent
  key.readInteger(); // private exponent; the primes below give the same result faster
  return {
    modulus,
    prime1: key.readInteger(),
    prime2: key.readInteger(),
    exponent1: key.readInteger(),
    exponent2: key.readInteger(),
    coefficient: key.readInteger(),
  };
}

function parsePrivateKey(pem: string): RsaPrivateKey {
  const match = PEM_PATTERN.exec(pem);
  if (!match) throw new Error(PRIVATE_KEY_FORMAT_ERROR);
  const [, label = '', contents = ''] = match;
  if (contents.includes(ENCRYPTED_PEM_HEADER)) throw new Error(PRIVATE_KEY_UNSUPPORTED_ERROR);
  let der: Uint8Array;
  try {
    der = decodeBase64(contents);
  } catch {
    throw new Error(PRIVATE_KEY_FORMAT_ERROR);
  }
  if (label === PKCS1_LABEL) return parsePkcs1(der);
  if (label !== PKCS8_LABEL) throw new Error(PRIVATE_KEY_UNSUPPORTED_ERROR);
  const wrapper = new DerReader(new DerReader(der).read(DER_SEQUENCE));
  wrapper.readInteger(); // version
  wrapper.read(DER_SEQUENCE); // algorithm; a key that is not RSA fails to parse below
  return parsePkcs1(wrapper.read(DER_OCTET_STRING));
}

function modularPower(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  let factor = base % modulus;
  for (let rest = exponent; rest > 0n; rest >>= 1n) {
    if (rest & 1n) result = (result * factor) % modulus;
    factor = (factor * factor) % modulus;
  }
  return result;
}

/** The RSA private operation through the Chinese remainder theorem (RFC 8017, 5.1.2). */
function decryptBlock(key: RsaPrivateKey, block: bigint): bigint {
  const part1 = modularPower(block, key.exponent1, key.prime1);
  const part2 = modularPower(block, key.exponent2, key.prime2);
  const difference = (((part1 - part2) % key.prime1) + key.prime1) % key.prime1;
  return part2 + ((key.coefficient * difference) % key.prime1) * key.prime2;
}

function removePadding(bytes: Uint8Array): Uint8Array {
  const separator = bytes.indexOf(0, PADDING_START.length);
  const hasPadding =
    PADDING_START.every((byte, index) => bytes[index] === byte) &&
    separator >= PADDING_START.length + MIN_PADDING_BYTES;
  if (!hasPadding) throw new Error(PRIVATE_KEY_MISMATCH_ERROR);
  return bytes.slice(separator + 1);
}

/** Throws an error with a message for the form when the key or the match is wrong. */
export function decryptWindowsPassword(encryptedPassword: string, privateKeyPem: string): string {
  const key = parsePrivateKey(privateKeyPem);
  const encrypted = decodeBase64(encryptedPassword);
  const modulusLength = Math.ceil(key.modulus.toString(HEX_RADIX).length / HEX_DIGITS_PER_BYTE);
  if (encrypted.length !== modulusLength) throw new Error(PRIVATE_KEY_MISMATCH_ERROR);
  const block = toBigInt(encrypted);
  if (block >= key.modulus) throw new Error(PRIVATE_KEY_MISMATCH_ERROR);
  return new TextDecoder().decode(removePadding(toBytes(decryptBlock(key, block), modulusLength)));
}
