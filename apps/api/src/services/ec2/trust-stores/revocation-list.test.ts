import { describe, expect, it } from 'vitest';
import { isRevocationList } from './revocation-list.js';
import { createTestCa, createTestRevocationList } from './test-ca-certificate.js';

const CA = createTestCa('Test CA');
const LIST = createTestRevocationList(CA, [7, 9]);
const END_LINE = '-----END X509 CRL-----';

/** The list again after a change to its DER bytes, as a PEM block with correct base64. */
function withDer(change: (der: Buffer) => Buffer): string {
  const der = Buffer.from(LIST.split('\n').slice(1, -2).join(''), 'base64');
  return `-----BEGIN X509 CRL-----\n${change(der).toString('base64')}\n${END_LINE}\n`;
}

describe('isRevocationList', () => {
  it('should accept a list with and without revoked certificates, also with CRLF', () => {
    expect(isRevocationList(LIST)).toBe(true);
    expect(isRevocationList(createTestRevocationList(CA, []))).toBe(true);
    expect(isRevocationList(LIST.replace(/\n/g, '\r\n'))).toBe(true);
  });

  it.each([
    ['a certificate', CA.certificate],
    ['a certificate with the label of a list', CA.certificate.replace(/CERTIFICATE/g, 'X509 CRL')],
  ])('should refuse %s only by its label', (_name, text) => {
    // A certificate has the same outer shape, so the emulator is the one that refuses the second
    expect(isRevocationList(text)).toBe(text.includes('X509 CRL'));
  });

  it.each([
    ['empty text', ''],
    ['text before the block', `Certificate Revocation List\n${LIST}`],
    ['two lists', LIST + LIST],
    ['a block without its end', LIST.replace(END_LINE, '')],
    ['a line missing from the middle', LIST.split('\n').toSpliced(3, 1).join('\n')],
    ['bytes cut off the end', withDer((der) => der.subarray(0, -40))],
    ['bytes after the list', withDer((der) => Buffer.concat([der, Buffer.from([0, 0])]))],
    [
      'an inner length that is too long',
      withDer((der) => {
        const changed = Buffer.from(der);
        // The version INTEGER is the first element of the second sequence
        changed[changed.indexOf(Buffer.from([0x02, 0x01, 0x01])) + 1] = 0x7f;
        return changed;
      }),
    ],
    ['base64 that is not whole', LIST.replace(/.(\n-----END)/, '$1')],
  ])('should refuse %s', (_name, text) => {
    expect(isRevocationList(text)).toBe(false);
  });
});
