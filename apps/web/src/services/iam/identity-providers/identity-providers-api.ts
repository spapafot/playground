import { request } from '../../../api/client';
import type { TagsChange } from '../iam-types';

export type IdentityProviderType = 'SAML' | 'OIDC';
export type AssertionEncryptionMode = 'Required' | 'Allowed';

export interface IdentityProviderSummary {
  arn: string;
  /** The SAML provider name, or the OIDC provider URL without https://. */
  name: string;
  type: IdentityProviderType;
  createDate: string | null;
}

export interface SamlPrivateKey {
  keyId: string;
  timestamp: string | null;
}

export interface SamlProviderDetail extends IdentityProviderSummary {
  type: 'SAML';
  validUntil: string | null;
  metadataDocument: string;
  assertionEncryptionMode: AssertionEncryptionMode | null;
  privateKeys: SamlPrivateKey[];
  tags: Record<string, string>;
}

export interface OidcProviderDetail extends IdentityProviderSummary {
  type: 'OIDC';
  url: string;
  audiences: string[];
  thumbprints: string[];
  tags: Record<string, string>;
}

export type IdentityProviderDetail = SamlProviderDetail | OidcProviderDetail;

/** The thumbprints of the dialog, and those that it was opened with. */
export interface ThumbprintsChange {
  thumbprints: string[];
  loaded: string[];
}

export interface CreateSamlProviderInput {
  name: string;
  metadataDocument: string;
  tags?: Record<string, string>;
}

export interface CreateOidcProviderInput {
  url: string;
  audiences: string[];
  tags?: Record<string, string>;
}

export interface SamlEncryptionUpdate {
  assertionEncryptionMode?: AssertionEncryptionMode;
  addPrivateKey?: string;
  removePrivateKey?: string;
}

const BASE = '/iam/identity-providers';

export function identityProviderApiPath(arn: string): string {
  return `${BASE}/${encodeURIComponent(arn)}`;
}

export const identityProvidersApi = {
  list: async (): Promise<IdentityProviderSummary[]> =>
    (await request<{ identityProviders: IdentityProviderSummary[] }>(BASE)).identityProviders,
  get: async (arn: string): Promise<IdentityProviderDetail> =>
    (await request<{ identityProvider: IdentityProviderDetail }>(identityProviderApiPath(arn)))
      .identityProvider,
  createSaml: async (input: CreateSamlProviderInput): Promise<string> =>
    (await request<{ arn: string }>(`${BASE}/saml`, { method: 'POST', body: input })).arn,
  createOidc: async (input: CreateOidcProviderInput): Promise<string> =>
    (await request<{ arn: string }>(`${BASE}/oidc`, { method: 'POST', body: input })).arn,
  delete: (arn: string): Promise<void> =>
    request<void>(identityProviderApiPath(arn), { method: 'DELETE' }),
  setTags: (arn: string, change: TagsChange): Promise<void> =>
    request<void>(`${identityProviderApiPath(arn)}/tags`, { method: 'PUT', body: change }),
  replaceMetadata: (arn: string, metadataDocument: string): Promise<void> =>
    request<void>(`${identityProviderApiPath(arn)}/metadata`, {
      method: 'PUT',
      body: { metadataDocument },
    }),
  updateEncryption: (arn: string, update: SamlEncryptionUpdate): Promise<void> =>
    request<void>(`${identityProviderApiPath(arn)}/encryption`, { method: 'PATCH', body: update }),
  addAudience: (arn: string, audience: string): Promise<void> =>
    request<void>(`${identityProviderApiPath(arn)}/audiences`, {
      method: 'POST',
      body: { audience },
    }),
  removeAudience: (arn: string, audience: string): Promise<void> =>
    request<void>(`${identityProviderApiPath(arn)}/audiences/${encodeURIComponent(audience)}`, {
      method: 'DELETE',
    }),
  setThumbprints: (arn: string, change: ThumbprintsChange): Promise<void> =>
    request<void>(`${identityProviderApiPath(arn)}/thumbprints`, { method: 'PUT', body: change }),
};
