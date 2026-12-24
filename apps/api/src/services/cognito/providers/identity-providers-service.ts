import { isDeepStrictEqual } from 'node:util';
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
import { applyListEdit } from '../../shared/loaded-state.js';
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

export interface IdentityProviderInput {
  providerName: string;
  providerType: ProviderType;
  providerDetails: Record<string, string>;
  attributeMapping: Record<string, string>;
  idpIdentifiers: string[];
}

/** What an edit form changed. A member that is left out stays as it is. */
export interface IdentityProviderChanges {
  providerType: ProviderType;
  /** Only the changed keys; null removes one. */
  providerDetails?: Record<string, string | null | undefined>;
  /** Without "username": the stored username mapping is kept. */
  attributeMapping?: Record<string, string>;
  idpIdentifiers?: string[];
  /** The mapping and identifiers that the form was opened with; without them they are replaced. */
  loaded?: { attributeMapping?: Record<string, string>; idpIdentifiers?: string[] };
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

/**
 * The stored details with the changed keys. A key that is null goes. A SAML provider has one
 * metadata source, so a new one replaces the other.
 */
export function mergeProviderDetails(
  stored: Record<string, string>,
  changes: Record<string, string | null | undefined>,
): Record<string, string> {
  const merged = { ...stored };
  if (changes.MetadataFile) delete merged.MetadataURL;
  if (changes.MetadataURL) delete merged.MetadataFile;
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete merged[key];
    else if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/**
 * The stored mapping with only those attributes changed that the user mapped, edited or removed
 * since the form was opened with `loaded`. The username mapping stays unless the form sets one.
 */
export function mergeAttributeMapping(
  stored: Record<string, string>,
  desired: Record<string, string>,
  loaded: Record<string, string> = stored,
): Record<string, string> {
  const merged = { ...stored };
  for (const attribute of Object.keys(loaded)) {
    if (attribute !== USERNAME_ATTRIBUTE && !Object.hasOwn(desired, attribute)) {
      delete merged[attribute];
    }
  }
  for (const [attribute, source] of Object.entries(desired)) {
    if (loaded[attribute] !== source) merged[attribute] = source;
  }
  return merged;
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
 * Saves the edit form. ProviderDetails, AttributeMapping and IdpIdentifiers each replace what the
 * provider held, so the changes go into the stored ones first. What did not change is left out of
 * the request: the emulator runs OIDC discovery on the issuer whenever an update carries OIDC
 * details without all four endpoints, and fails when the issuer is unreachable, so sending them
 * unchanged would block a mapping-only edit of such a provider.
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
  const { providerDetails, attributeMapping, idpIdentifiers, loaded } = changes;
  const storedDetails = stored.ProviderDetails ?? {};
  const details = mergeProviderDetails(storedDetails, providerDetails ?? {});
  const storedIdentifiers = stored.IdpIdentifiers ?? [];
  const { IdentityProvider } = await client.send(
    new UpdateIdentityProviderCommand({
      UserPoolId: userPoolId,
      ProviderName: providerName,
      ProviderDetails: isDeepStrictEqual(details, storedDetails) ? undefined : details,
      AttributeMapping:
        attributeMapping &&
        mergeAttributeMapping(
          stored.AttributeMapping ?? {},
          attributeMapping,
          loaded?.attributeMapping,
        ),
      IdpIdentifiers:
        idpIdentifiers &&
        applyListEdit(
          storedIdentifiers,
          loaded?.idpIdentifiers ?? storedIdentifiers,
          idpIdentifiers,
        ),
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
