import {
  type CognitoIdentityProviderClient,
  CreateIdentityProviderCommand,
  DeleteIdentityProviderCommand,
  DescribeIdentityProviderCommand,
  GetSigningCertificateCommand,
  type IdentityProviderType,
  paginateListIdentityProviders,
  type ProviderDescription,
  UpdateIdentityProviderCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { ProvidersRequestError } from './providers-errors.js';

/** ListIdentityProviders takes at most 60 per page. */
const LIST_PAGE_SIZE = 60;
const PEM_LINE_LENGTH = 64;
const PEM_HEADER = '-----BEGIN CERTIFICATE-----';
const PEM_FOOTER = '-----END CERTIFICATE-----';
/** Cognito keeps this mapping on every provider that has one; the console cannot remove it. */
const USERNAME_ATTRIBUTE = 'username';

export const PROVIDER_TYPES = [
  'Google',
  'Facebook',
  'LoginWithAmazon',
  'SignInWithApple',
  'SAML',
  'OIDC',
] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

const SOCIAL_FORM_KEYS = ['client_id', 'client_secret', 'authorize_scopes'] as const;

/**
 * The ProviderDetails keys the add and edit forms set, per type. UpdateIdentityProvider replaces
 * the whole ProviderDetails map (probed: an update with only client_id dropped the client
 * secret), so an update sends these from the form and every other stored key as it was: the
 * endpoints Cognito fills in for social providers and SAML options set outside Playground.
 */
export const FORM_DETAIL_KEYS: Record<ProviderType, readonly string[]> = {
  Google: SOCIAL_FORM_KEYS,
  Facebook: SOCIAL_FORM_KEYS,
  LoginWithAmazon: SOCIAL_FORM_KEYS,
  SignInWithApple: ['client_id', 'team_id', 'key_id', 'private_key', 'authorize_scopes'],
  OIDC: [
    ...SOCIAL_FORM_KEYS,
    'attributes_request_method',
    'oidc_issuer',
    'authorize_url',
    'token_url',
    'attributes_url',
    'jwks_uri',
  ],
  SAML: ['MetadataFile', 'MetadataURL'],
};

export interface IdentityProviderSummary {
  providerName: string;
  /** One of PROVIDER_TYPES for every provider the emulator creates. */
  providerType: string;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface IdentityProviderDetail extends IdentityProviderSummary {
  /** Cognito's own keys (client_id, authorize_scopes, MetadataFile...), secrets included. */
  providerDetails: Record<string, string>;
  /** User pool attribute to provider attribute. */
  attributeMapping: Record<string, string>;
  idpIdentifiers: string[];
}

export interface IdentityProviderChanges {
  providerType: ProviderType;
  providerDetails: Record<string, string>;
  /** Without "username": the stored username mapping is kept. */
  attributeMapping: Record<string, string>;
  idpIdentifiers: string[];
}

export interface IdentityProviderInput extends IdentityProviderChanges {
  providerName: string;
}

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toIdentityProviderSummary(
  provider: ProviderDescription | IdentityProviderType,
): IdentityProviderSummary {
  return {
    providerName: provider.ProviderName ?? '',
    providerType: provider.ProviderType ?? '',
    creationDate: isoDate(provider.CreationDate),
    lastModifiedDate: isoDate(provider.LastModifiedDate),
  };
}

export function toIdentityProviderDetail(provider: IdentityProviderType): IdentityProviderDetail {
  return {
    ...toIdentityProviderSummary(provider),
    providerDetails: provider.ProviderDetails ?? {},
    attributeMapping: provider.AttributeMapping ?? {},
    idpIdentifiers: provider.IdpIdentifiers ?? [],
  };
}

function requireProvider(
  provider: IdentityProviderType | undefined,
  operation: string,
): IdentityProviderType {
  if (!provider) throw new Error(`${operation} returned no identity provider.`);
  return provider;
}

/** The stored details without the keys the form owns, plus the form's values. */
export function mergeProviderDetails(
  providerType: ProviderType,
  stored: Record<string, string>,
  changes: Record<string, string>,
): Record<string, string> {
  const formKeys = FORM_DETAIL_KEYS[providerType];
  const kept = Object.entries(stored).filter(([key]) => !formKeys.includes(key));
  return { ...Object.fromEntries(kept), ...changes };
}

function sameDetails(first: Record<string, string>, second: Record<string, string>): boolean {
  const firstEntries = Object.entries(first);
  return (
    firstEntries.length === Object.keys(second).length &&
    firstEntries.every(([key, value]) => second[key] === value)
  );
}

/** The new mapping, with the stored username mapping unless the change sets its own. */
export function mergeAttributeMapping(
  stored: Record<string, string>,
  changes: Record<string, string>,
): Record<string, string> {
  const username = stored[USERNAME_ATTRIBUTE];
  return username === undefined ? changes : { [USERNAME_ATTRIBUTE]: username, ...changes };
}

/** GetSigningCertificate answers the bare base64 DER; the console offers it as a .crt (PEM). */
export function toPemCertificate(certificate: string): string {
  if (certificate.includes(PEM_HEADER)) return certificate;
  const base64 = certificate.replace(/\s+/g, '');
  const lines: string[] = [];
  for (let start = 0; start < base64.length; start += PEM_LINE_LENGTH) {
    lines.push(base64.slice(start, start + PEM_LINE_LENGTH));
  }
  return [PEM_HEADER, ...lines, PEM_FOOTER, ''].join('\n');
}

export async function listIdentityProviders(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<IdentityProviderSummary[]> {
  const providers: IdentityProviderSummary[] = [];
  const pages = paginateListIdentityProviders(
    { client, pageSize: LIST_PAGE_SIZE },
    { UserPoolId: userPoolId, MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) {
    providers.push(...(page.Providers ?? []).map(toIdentityProviderSummary));
  }
  return providers;
}

async function describeIdentityProvider(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  providerName: string,
): Promise<IdentityProviderType> {
  const { IdentityProvider } = await client.send(
    new DescribeIdentityProviderCommand({ UserPoolId: userPoolId, ProviderName: providerName }),
  );
  return requireProvider(IdentityProvider, 'DescribeIdentityProvider');
}

export async function getIdentityProvider(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  providerName: string,
): Promise<IdentityProviderDetail> {
  return toIdentityProviderDetail(await describeIdentityProvider(client, userPoolId, providerName));
}

export async function createIdentityProvider(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: IdentityProviderInput,
): Promise<IdentityProviderDetail> {
  const { IdentityProvider } = await client.send(
    new CreateIdentityProviderCommand({
      UserPoolId: userPoolId,
      ProviderName: input.providerName,
      ProviderType: input.providerType,
      ProviderDetails: input.providerDetails,
      AttributeMapping: input.attributeMapping,
      IdpIdentifiers: input.idpIdentifiers,
    }),
  );
  return toIdentityProviderDetail(requireProvider(IdentityProvider, 'CreateIdentityProvider'));
}

/**
 * Saves the edit form. ProviderDetails and AttributeMapping each replace what the provider held,
 * so the stored values the form does not show are merged back in first. Unchanged details are
 * left out of the request: the emulator runs OIDC discovery on the issuer whenever an update
 * carries OIDC details without all four endpoints, and fails when the issuer is unreachable, so
 * sending them unchanged would block a mapping-only edit of such a provider.
 */
export async function updateIdentityProvider(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  providerName: string,
  changes: IdentityProviderChanges,
): Promise<IdentityProviderDetail> {
  const stored = await describeIdentityProvider(client, userPoolId, providerName);
  if (stored.ProviderType !== changes.providerType) {
    throw new ProvidersRequestError(
      'VALIDATION_ERROR',
      `The identity provider ${providerName} is of type ${stored.ProviderType ?? 'unknown'}, ` +
        `not ${changes.providerType}.`,
    );
  }
  const storedDetails = stored.ProviderDetails ?? {};
  const details = mergeProviderDetails(
    changes.providerType,
    storedDetails,
    changes.providerDetails,
  );
  const { IdentityProvider } = await client.send(
    new UpdateIdentityProviderCommand({
      UserPoolId: userPoolId,
      ProviderName: providerName,
      ProviderDetails: sameDetails(details, storedDetails) ? undefined : details,
      AttributeMapping: mergeAttributeMapping(
        stored.AttributeMapping ?? {},
        changes.attributeMapping,
      ),
      IdpIdentifiers: changes.idpIdentifiers,
    }),
  );
  return toIdentityProviderDetail(requireProvider(IdentityProvider, 'UpdateIdentityProvider'));
}

export async function deleteIdentityProvider(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  providerName: string,
): Promise<void> {
  await client.send(
    new DeleteIdentityProviderCommand({ UserPoolId: userPoolId, ProviderName: providerName }),
  );
}

/** The certificate SAML providers use to check the requests the pool signs, as PEM. */
export async function getSigningCertificate(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<string> {
  const { Certificate } = await client.send(
    new GetSigningCertificateCommand({ UserPoolId: userPoolId }),
  );
  if (!Certificate) throw new Error('GetSigningCertificate returned no certificate.');
  return toPemCertificate(Certificate);
}
