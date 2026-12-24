import { describe, expect, it } from 'vitest';
import { createTestDomainCertificate } from '../apigateway/domain-names/test-domain-certificate.js';
import { parseTruststore } from './truststore.js';

const FIRST = createTestDomainCertificate('First CA').certificate;
const SECOND = createTestDomainCertificate('Second CA').certificate;

describe('parseTruststore', () => {
  it('should read every certificate of a bundle, with blank lines and CRLF between them', () => {
    // Act
    const certificates = parseTruststore(`\n${FIRST}\r\n\r\n${SECOND.replace(/\n/g, '\r\n')}\n`);

    // Assert
    expect(certificates.map((certificate) => certificate.subject)).toEqual([
      'CN=First CA',
      'CN=Second CA',
    ]);
  });

  it('should refuse a certificate whose body has bytes after the certificate', () => {
    // Arrange
    const padded = FIRST.replace('-----END CERTIFICATE-----', 'AAAA\n-----END CERTIFICATE-----');

    // Act and assert
    expect(() => parseTruststore(padded)).toThrow(
      'Certificate 1 of the truststore is not a valid PEM certificate.',
    );
  });

  it('should refuse a body with characters that are not base64', () => {
    // Arrange
    const marked = FIRST.replace(/\n([A-Za-z0-9+/]{10})/, '\n$1*');

    // Act and assert
    expect(() => parseTruststore(marked)).toThrow('Certificate 1 of the truststore');
  });
});
