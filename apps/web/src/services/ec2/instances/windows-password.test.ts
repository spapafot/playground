import { constants, generateKeyPairSync, publicEncrypt } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  decryptWindowsPassword,
  PRIVATE_KEY_FORMAT_ERROR,
  PRIVATE_KEY_MISMATCH_ERROR,
  PRIVATE_KEY_UNSUPPORTED_ERROR,
} from './windows-password';

const PASSWORD = 'n&Tr7;Kq(2)=x.P@';
const keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pkcs1Key = keyPair.privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
const encryptedPassword = publicEncrypt(
  { key: keyPair.publicKey, padding: constants.RSA_PKCS1_PADDING },
  Buffer.from(PASSWORD),
).toString('base64');

describe('decryptWindowsPassword', () => {
  it('should decrypt with the .pem file EC2 hands out', () => {
    expect(decryptWindowsPassword(encryptedPassword, pkcs1Key)).toBe(PASSWORD);
  });

  it('should decrypt with a PKCS#8 key and with text around the key', () => {
    // Arrange
    const pkcs8Key = keyPair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    // Act
    const password = decryptWindowsPassword(encryptedPassword, `\n my key \n${pkcs8Key}\n\n`);

    // Assert
    expect(password).toBe(PASSWORD);
  });

  it.each([2048, 4096])('should refuse another %i-bit key', (modulusLength) => {
    // Arrange
    const otherKey = generateKeyPairSync('rsa', { modulusLength })
      .privateKey.export({ type: 'pkcs1', format: 'pem' })
      .toString();

    // Act and assert
    expect(() => decryptWindowsPassword(encryptedPassword, otherKey)).toThrow(
      PRIVATE_KEY_MISMATCH_ERROR,
    );
  });

  it('should refuse text that is not a private key', () => {
    expect(() => decryptWindowsPassword(encryptedPassword, 'not a key')).toThrow(
      PRIVATE_KEY_FORMAT_ERROR,
    );
    expect(() =>
      decryptWindowsPassword(encryptedPassword, pkcs1Key.replace(/\n[^\n]+/, '\n###')),
    ).toThrow(PRIVATE_KEY_FORMAT_ERROR);
  });

  it('should refuse a key that is cut short', () => {
    // Arrange
    const lines = pkcs1Key.split('\n');
    const cutKey = [...lines.slice(0, 5), ...lines.slice(-2)].join('\n');

    // Act and assert
    expect(() => decryptWindowsPassword(encryptedPassword, cutKey)).toThrow(
      PRIVATE_KEY_FORMAT_ERROR,
    );
  });

  it('should refuse keys that are not RSA and keys with a passphrase', () => {
    // Arrange
    const ed25519Key = generateKeyPairSync('ed25519')
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString();
    const keyWithPassphrase = keyPair.privateKey
      .export({ type: 'pkcs1', format: 'pem', cipher: 'aes-256-cbc', passphrase: 'secret' })
      .toString();

    // Act and assert
    expect(() => decryptWindowsPassword(encryptedPassword, ed25519Key)).toThrow(
      PRIVATE_KEY_UNSUPPORTED_ERROR,
    );
    expect(() => decryptWindowsPassword(encryptedPassword, keyWithPassphrase)).toThrow(
      PRIVATE_KEY_UNSUPPORTED_ERROR,
    );
  });
});
