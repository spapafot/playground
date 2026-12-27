// Fixtures for the Domains & DNS and certificate page tests, shaped like the emulator's answers
// (probe of 2026-11-21).
import type { CertificateSummary } from '../lightsail-types';
import type { AliasTarget, DomainEntrySummary, DomainSummary } from './domains-types';

export const ZONE = 'lc-ls-dns-a.example.com';
export const DOMAINS_API = '/api/lightsail/domains';
export const ALIAS_TARGETS_API = '/api/lightsail/domains/alias-targets';
export const CERTIFICATES_API = '/api/lightsail/certificates';

export function domainApi(name: string = ZONE, suffix = ''): string {
  return `${DOMAINS_API}/${encodeURIComponent(name)}${suffix}`;
}

export function testEntry(overrides: Partial<DomainEntrySummary> = {}): DomainEntrySummary {
  return {
    id: 'dbab5d41-cfcb-6ffc-bc22-39806a2a93ec',
    name: `www.${ZONE}`,
    type: 'A',
    target: '192.0.2.10',
    isAlias: false,
    ...overrides,
  };
}

export function testDomain(overrides: Partial<DomainSummary> = {}): DomainSummary {
  return {
    name: ZONE,
    arn: 'arn:aws:lightsail:global:000000000000:Domain/a34ee711-7fa2-4401-cc91-bc0cb1e0967c',
    createdAt: '2026-11-21T14:34:50.300Z',
    entries: [
      testEntry(),
      testEntry({
        id: 'c687a27d-e7aa-6963-3982-9ec49e3a2588',
        name: ZONE,
        type: 'TXT',
        target: '"v=spf1 -all"',
      }),
    ],
    tags: [{ key: 'team', value: 'dns' }],
    ...overrides,
  };
}

export const testAliasTargets: AliasTarget[] = [
  {
    resourceType: 'LoadBalancer',
    name: 'lc-ls-dns-lb',
    dnsName: 'lc-ls-dns-lb-1a2b.us-east-1.lb.lightsail.local',
  },
  {
    resourceType: 'ContainerService',
    name: 'lc-ls-dns-api',
    dnsName: '127.0.0.1:9297/lightsail-container-service/us-east-1/lc-ls-dns-api/1a2b',
  },
];

export function testCertificate(overrides: Partial<CertificateSummary> = {}): CertificateSummary {
  return {
    name: 'lc-ls-dns-cert',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Certificate/2581280a-a445-45fa-0d11-0d409b40e52d',
    domainName: `www.${ZONE}`,
    subjectAlternativeNames: [ZONE],
    status: 'ISSUED',
    inUseResourceCount: 0,
    createdAt: '2026-11-21T14:35:25.185Z',
    issuedAt: '2026-11-21T14:35:25.685Z',
    notAfter: '2027-12-21T14:35:25.685Z',
    domainValidationRecords: [
      {
        domainName: `www.${ZONE}`,
        recordName: null,
        recordType: null,
        recordValue: null,
        validationStatus: 'SUCCESS',
      },
      {
        domainName: ZONE,
        recordName: null,
        recordType: null,
        recordValue: null,
        validationStatus: 'SUCCESS',
      },
    ],
    tags: [],
    ...overrides,
  };
}
