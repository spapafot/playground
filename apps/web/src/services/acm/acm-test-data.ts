import type { CertificateDetail, CertificateSummary } from './acm-types';

export const CERTIFICATES_URL = '/api/acm/certificates';
export const IMPORT_URL = `${CERTIFICATES_URL}/import`;
export const FIRST_ID = '11111111-2222-4333-8444-555555555555';
export const SECOND_ID = '66666666-7777-4888-8999-000000000000';
export const LOAD_BALANCER_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/shop/4b5a69780f1e2d3c';

/** Well-formed for the check of the form, but not a real certificate or key. */
export const CERTIFICATE_PEM =
  '-----BEGIN CERTIFICATE-----\nMIIBIjANBgkq\n-----END CERTIFICATE-----\n';
export const PRIVATE_KEY_PEM =
  '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADAN\n-----END PRIVATE KEY-----\n';

export function certificateUrl(certificateId: string, suffix = ''): string {
  return `${CERTIFICATES_URL}/${certificateId}${suffix}`;
}

function certificateArn(certificateId: string): string {
  return `arn:aws:acm:us-east-1:000000000000:certificate/${certificateId}`;
}

export function createCertificateSummary(
  overrides: Partial<CertificateSummary> = {},
): CertificateSummary {
  const id = overrides.id ?? FIRST_ID;
  return {
    arn: certificateArn(id),
    id,
    domainName: 'www.example.net',
    status: 'ISSUED',
    type: 'AMAZON_ISSUED',
    isInUse: false,
    renewalEligibility: 'ELIGIBLE',
    keyAlgorithm: 'RSA-2048',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

export function createCertificateDetail(
  overrides: Partial<CertificateDetail> = {},
): CertificateDetail {
  const id = overrides.id ?? FIRST_ID;
  return {
    arn: certificateArn(id),
    id,
    domainName: 'www.example.net',
    alternativeNames: ['www.example.net', 'example.net'],
    status: 'ISSUED',
    failureReason: null,
    type: 'AMAZON_ISSUED',
    renewalEligibility: 'ELIGIBLE',
    keyPairOrigin: 'AWS_MANAGED',
    keyAlgorithm: 'RSA-2048',
    signatureAlgorithm: 'SHA256WITHRSA',
    serialNumber: '0a:1b:2c:3d',
    exportOption: 'DISABLED',
    validationMethod: 'DNS',
    createdAt: '2026-12-01T10:00:00.000Z',
    issuedAt: '2026-12-01T10:03:00.000Z',
    importedAt: null,
    notBefore: '2026-12-01T09:00:00.000Z',
    notAfter: '2027-06-01T09:00:00.000Z',
    domainValidations: [
      {
        domainName: 'www.example.net',
        status: 'SUCCESS',
        renewalStatus: null,
        record: {
          name: '_a1.www.example.net.',
          type: 'CNAME',
          value: '_b1.validations.example.',
        },
      },
      {
        domainName: 'example.net',
        status: 'SUCCESS',
        renewalStatus: 'PENDING_VALIDATION',
        record: { name: '_a2.example.net.', type: 'CNAME', value: '_b2.validations.example.' },
      },
    ],
    inUseBy: [],
    tags: {},
    ...overrides,
  };
}

export function createImportedCertificate(
  overrides: Partial<CertificateDetail> = {},
): CertificateDetail {
  return createCertificateDetail({
    type: 'IMPORTED',
    keyPairOrigin: 'CUSTOMER_PROVIDED',
    renewalEligibility: 'INELIGIBLE',
    validationMethod: null,
    domainValidations: [],
    issuedAt: null,
    importedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  });
}
