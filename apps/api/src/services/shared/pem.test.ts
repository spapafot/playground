import { generateKeyPairSync, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  singlePemLabel,
  toCertificateChainPem,
  toCertificatePem,
  toPrivateKeyPem,
  toSshPublicKey,
} from './pem.js';

const CERTIFICATE = readFileSync(
  new URL('../iam/user-credentials/fixtures/test-certificate.pem', import.meta.url),
  'utf8',
);
const RSA_KEY_BITS = 2048;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: RSA_KEY_BITS });
const PKCS8_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const PKCS1_KEY = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
const SPKI_KEY = publicKey.export({ type: 'spki', format: 'pem' }).toString();
/** The certificate cut off in the middle of its base64, as a truncated upload would be. */
const TRUNCATED_CERTIFICATE = CERTIFICATE.slice(0, CERTIFICATE.length / 2);

/** An ssh-rsa line built from the RSA public key, as ssh-keygen writes it. */
function sshRsaLine(comment = 'me@laptop'): string {
  const jwk = publicKey.export({ format: 'jwk' });
  const field = (bytes: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    return Buffer.concat([length, bytes]);
  };
  const mpint = (base64url: string) => {
    const bytes = Buffer.from(base64url, 'base64url');
    return field(bytes[0]! >= 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes);
  };
  const blob = Buffer.concat([
    field(Buffer.from('ssh-rsa')),
    mpint(jwk.e ?? ''),
    mpint(jwk.n ?? ''),
  ]);
  return `ssh-rsa ${blob.toString('base64')} ${comment}`;
}

describe('PEM checks', () => {
  describe('certificates', () => {
    it('should send Node re-encoding of a certificate with whitespace around it', () => {
      // Act
      const pem = toCertificatePem(`\n  ${CERTIFICATE.replace(/\n/g, '\r\n')}  \n`);

      // Assert
      expect(pem).toBe(new X509Certificate(CERTIFICATE).toString());
    });

    it.each([
      ['trailing text', `${CERTIFICATE}\nnot a certificate`],
      ['leading text', `subject=CN=test\n${CERTIFICATE}`],
      ['a second, truncated certificate', `${CERTIFICATE}\n${TRUNCATED_CERTIFICATE}`],
      ['a truncated certificate', TRUNCATED_CERTIFICATE],
      ['a private key', PKCS8_KEY],
      ['text', 'not a certificate'],
    ])('should refuse a body with %s', (_label, body) => {
      // Act
      const pem = toCertificatePem(body);

      // Assert
      expect(pem).toBeNull();
    });
  });

  describe('certificate chains', () => {
    const REENCODED = new X509Certificate(CERTIFICATE).toString();
    /** Cut inside its base64, but with its END line. */
    const CUT_CERTIFICATE = [
      ...CERTIFICATE.trim().split('\n').slice(0, 5),
      '-----END CERTIFICATE-----',
    ].join('\n');

    it('should re-encode every certificate in the order given', () => {
      // Act
      const pem = toCertificateChainPem(`${CERTIFICATE.replace(/\n/g, '\r\n')}\n\n${CERTIFICATE}`);

      // Assert
      expect(pem).toBe(REENCODED + REENCODED);
    });

    it.each([
      ['a cut certificate at the end', `${CERTIFICATE}\n${CUT_CERTIFICATE}`],
      ['a cut certificate at the start', `${CUT_CERTIFICATE}\n${CERTIFICATE}`],
      ['a certificate without its END line', `${CERTIFICATE}\n${TRUNCATED_CERTIFICATE}`],
      ['text between the certificates', `${CERTIFICATE}\nissuer\n${CERTIFICATE}`],
      ['a private key', `${CERTIFICATE}\n${PKCS8_KEY}`],
      ['nothing', ''],
    ])('should refuse a chain with %s', (_label, chain) => {
      // Act
      const pem = toCertificateChainPem(chain);

      // Assert
      expect(pem).toBeNull();
    });
  });

  describe('private keys', () => {
    it.each([
      ['PKCS#8', PKCS8_KEY],
      ['PKCS#1', PKCS1_KEY],
    ])('should re-export a %s key as PKCS#8', (_label, body) => {
      // Act
      const pem = toPrivateKeyPem(body);

      // Assert
      expect(pem).toBe(PKCS8_KEY);
    });

    it.each([
      ['a certificate', CERTIFICATE],
      ['a public key', SPKI_KEY],
      ['a key with trailing text', `${PKCS8_KEY}\nextra`],
      ['a key and a certificate', `${PKCS8_KEY}${CERTIFICATE}`],
      [
        'an encrypted key',
        privateKey
          .export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: 'secret' })
          .toString(),
      ],
    ])('should refuse %s', (_label, body) => {
      // Act
      const pem = toPrivateKeyPem(body);

      // Assert
      expect(pem).toBeNull();
    });
  });

  describe('SSH public keys', () => {
    it('should rebuild an ssh-rsa line without its comment', () => {
      // Arrange
      const line = sshRsaLine();

      // Act
      const key = toSshPublicKey(`${line}\n`);

      // Assert
      expect(key).toBe(line.replace(/ me@laptop$/, ''));
    });

    it('should rebuild an ssh-ed25519 line', () => {
      // Arrange
      const ed25519 = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
      const field = (bytes: Buffer) => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(bytes.length);
        return Buffer.concat([length, bytes]);
      };
      const blob = Buffer.concat([
        field(Buffer.from('ssh-ed25519')),
        field(Buffer.from(ed25519.x ?? '', 'base64url')),
      ]);
      const line = `ssh-ed25519 ${blob.toString('base64')}`;

      // Act
      const key = toSshPublicKey(line);

      // Assert
      expect(key).toBe(line);
    });

    it('should re-export a PEM public key', () => {
      // Act
      const key = toSshPublicKey(SPKI_KEY);

      // Assert
      expect(key).toBe(SPKI_KEY);
    });

    it.each([
      ['a type that does not match the key', sshRsaLine().replace(/^ssh-rsa/, 'ssh-ed25519')],
      ['two keys', `${sshRsaLine()}\n${sshRsaLine()}`],
      ['a certificate', CERTIFICATE],
      ['a private key', PKCS8_KEY],
      ['a cut-off blob', sshRsaLine().slice(0, 20)],
      ['a blob cut off in the key', sshRsaLine('x').slice(0, 200)],
    ])('should refuse %s', (_label, body) => {
      // Act
      const key = toSshPublicKey(body);

      // Assert
      expect(key).toBeNull();
    });
  });

  it('should find no label when there are two PEM blocks', () => {
    // Act
    const label = singlePemLabel(`${CERTIFICATE}${CERTIFICATE}`);

    // Assert
    expect(label).toBeNull();
  });
});
