import type { OidcProviderDetail, SamlProviderDetail } from './identity-providers-api';

export const SAML_ARN = 'arn:aws:iam::000000000000:saml-provider/corp-idp';
export const OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/token.example.com';
export const PROVIDERS_URL = '/api/iam/identity-providers';
export const METADATA = `<EntityDescriptor>${'x'.repeat(1000)}</EntityDescriptor>`;

export function providerUrl(arn: string, suffix = ''): string {
  return `${PROVIDERS_URL}/${encodeURIComponent(arn)}${suffix}`;
}

export function providerPage(arn: string): string {
  return `/iam/identity-providers/${encodeURIComponent(arn)}`;
}

export function createSamlDetail(changes: Partial<SamlProviderDetail> = {}): SamlProviderDetail {
  return {
    arn: SAML_ARN,
    name: 'corp-idp',
    type: 'SAML',
    createDate: '2026-12-01T10:00:00.000Z',
    validUntil: '2126-12-01T10:00:00.000Z',
    metadataDocument: METADATA,
    assertionEncryptionMode: 'Allowed',
    privateKeys: [],
    tags: {},
    ...changes,
  };
}

export function createOidcDetail(changes: Partial<OidcProviderDetail> = {}): OidcProviderDetail {
  return {
    arn: OIDC_ARN,
    name: 'token.example.com',
    type: 'OIDC',
    createDate: '2026-12-01T10:00:00.000Z',
    url: 'https://token.example.com',
    audiences: ['app-1'],
    thumbprints: ['a'.repeat(40)],
    tags: {},
    ...changes,
  };
}
