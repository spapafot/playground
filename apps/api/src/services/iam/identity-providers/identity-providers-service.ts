import {
  AddClientIDToOpenIDConnectProviderCommand,
  CreateOpenIDConnectProviderCommand,
  CreateSAMLProviderCommand,
  DeleteOpenIDConnectProviderCommand,
  DeleteSAMLProviderCommand,
  GetOpenIDConnectProviderCommand,
  GetSAMLProviderCommand,
  ListOpenIDConnectProvidersCommand,
  ListSAMLProvidersCommand,
  RemoveClientIDFromOpenIDConnectProviderCommand,
  TagOpenIDConnectProviderCommand,
  TagSAMLProviderCommand,
  UntagOpenIDConnectProviderCommand,
  UntagSAMLProviderCommand,
  UpdateOpenIDConnectProviderThumbprintCommand,
  UpdateSAMLProviderCommand,
  type AssertionEncryptionModeType,
} from '@aws-sdk/client-iam';
import { mergeList } from '../../shared/merge-edit.js';
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
import { hasTags } from '../iam-common.js';
import type { IamContext } from '../iam-context.js';
import { toTagList, toTagMap } from '../iam-mappers.js';

const SAML_ARN_PART = ':saml-provider/';
const OIDC_ARN_PART = ':oidc-provider/';
const HTTPS_PREFIX = 'https://';
/** The thumbprints that one provider can have. */
export const MAX_THUMBPRINTS = 5;

export type IdentityProviderType = 'SAML' | 'OIDC';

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
  /** "Required" or "Allowed": whether SAML assertions must be encrypted. */
  assertionEncryptionMode: string | null;
  privateKeys: SamlPrivateKey[];
  tags: Record<string, string>;
}

export interface OidcProviderDetail extends IdentityProviderSummary {
  type: 'OIDC';
  /** The provider URL with https://, as the console shows it. */
  url: string;
  audiences: string[];
  thumbprints: string[];
  tags: Record<string, string>;
}

export type IdentityProviderDetail = SamlProviderDetail | OidcProviderDetail;

export interface CreateSamlProviderInput {
  name: string;
  metadataDocument: string;
  tags?: Record<string, string>;
}

export interface CreateOidcProviderInput {
  url: string;
  audiences: string[];
  thumbprints?: string[];
  tags?: Record<string, string>;
}

export interface SamlEncryptionUpdate {
  assertionEncryptionMode?: AssertionEncryptionModeType;
  addPrivateKey?: string;
  removePrivateKey?: string;
}

function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function identityProviderType(arn: string): IdentityProviderType {
  return arn.includes(SAML_ARN_PART) ? 'SAML' : 'OIDC';
}

function nameFromArn(arn: string): string {
  const marker = arn.includes(SAML_ARN_PART) ? SAML_ARN_PART : OIDC_ARN_PART;
  return arn.slice(arn.indexOf(marker) + marker.length);
}

async function getOidcProvider(context: IamContext, arn: string): Promise<OidcProviderDetail> {
  const response = await context
    .iam()
    .send(new GetOpenIDConnectProviderCommand({ OpenIDConnectProviderArn: arn }));
  return {
    arn,
    name: nameFromArn(arn),
    type: 'OIDC',
    createDate: toIso(response.CreateDate),
    url: `${HTTPS_PREFIX}${response.Url ?? nameFromArn(arn)}`,
    audiences: response.ClientIDList ?? [],
    thumbprints: response.ThumbprintList ?? [],
    tags: toTagMap(response.Tags),
  };
}

async function getSamlProvider(context: IamContext, arn: string): Promise<SamlProviderDetail> {
  const response = await context.iam().send(new GetSAMLProviderCommand({ SAMLProviderArn: arn }));
  return {
    arn,
    name: nameFromArn(arn),
    type: 'SAML',
    createDate: toIso(response.CreateDate),
    validUntil: toIso(response.ValidUntil),
    metadataDocument: response.SAMLMetadataDocument ?? '',
    assertionEncryptionMode: response.AssertionEncryptionMode ?? null,
    privateKeys: (response.PrivateKeyList ?? []).map((key) => ({
      keyId: key.KeyId ?? '',
      timestamp: toIso(key.Timestamp),
    })),
    tags: toTagMap(response.Tags),
  };
}

/** SAML and OIDC providers together, as the console's Identity providers list shows them. */
export async function listIdentityProviders(
  context: IamContext,
): Promise<IdentityProviderSummary[]> {
  const [saml, oidc] = await Promise.all([
    context.iam().send(new ListSAMLProvidersCommand({})),
    context.iam().send(new ListOpenIDConnectProvidersCommand({})),
  ]);
  const samlProviders = (saml.SAMLProviderList ?? []).map((provider): IdentityProviderSummary => ({
    arn: provider.Arn ?? '',
    name: nameFromArn(provider.Arn ?? ''),
    type: 'SAML',
    createDate: toIso(provider.CreateDate),
  }));
  // ListOpenIDConnectProviders answers ARNs only, so the creation time needs a Get each
  const oidcProviders = await Promise.all(
    (oidc.OpenIDConnectProviderList ?? []).map(async (entry) => {
      const { arn, name, type, createDate } = await getOidcProvider(context, entry.Arn ?? '');
      return { arn, name, type, createDate };
    }),
  );
  return [...samlProviders, ...oidcProviders].sort((a, b) => a.name.localeCompare(b.name));
}

export async function getIdentityProvider(
  context: IamContext,
  arn: string,
): Promise<IdentityProviderDetail> {
  return identityProviderType(arn) === 'SAML'
    ? getSamlProvider(context, arn)
    : getOidcProvider(context, arn);
}

export async function createSamlProvider(
  context: IamContext,
  input: CreateSamlProviderInput,
): Promise<string> {
  const response = await context.iam().send(
    new CreateSAMLProviderCommand({
      Name: input.name,
      SAMLMetadataDocument: input.metadataDocument,
      Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
    }),
  );
  return response.SAMLProviderArn ?? '';
}

/** The emulator works out a thumbprint itself when none is given, as IAM does today. */
export async function createOidcProvider(
  context: IamContext,
  input: CreateOidcProviderInput,
): Promise<string> {
  const response = await context.iam().send(
    new CreateOpenIDConnectProviderCommand({
      Url: input.url,
      ClientIDList: input.audiences,
      ThumbprintList: input.thumbprints?.length ? input.thumbprints : undefined,
      Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
    }),
  );
  return response.OpenIDConnectProviderArn ?? '';
}

export async function replaceSamlMetadata(
  context: IamContext,
  arn: string,
  metadataDocument: string,
): Promise<void> {
  await context.iam().send(
    new UpdateSAMLProviderCommand({
      SAMLProviderArn: arn,
      SAMLMetadataDocument: metadataDocument,
    }),
  );
}

export async function updateSamlEncryption(
  context: IamContext,
  arn: string,
  update: SamlEncryptionUpdate,
): Promise<void> {
  await context.iam().send(
    new UpdateSAMLProviderCommand({
      SAMLProviderArn: arn,
      AssertionEncryptionMode: update.assertionEncryptionMode,
      AddPrivateKey: update.addPrivateKey,
      RemovePrivateKey: update.removePrivateKey,
    }),
  );
}

export async function addAudience(
  context: IamContext,
  arn: string,
  audience: string,
): Promise<void> {
  await context.iam().send(
    new AddClientIDToOpenIDConnectProviderCommand({
      OpenIDConnectProviderArn: arn,
      ClientID: audience,
    }),
  );
}

export async function removeAudience(
  context: IamContext,
  arn: string,
  audience: string,
): Promise<void> {
  await context.iam().send(
    new RemoveClientIDFromOpenIDConnectProviderCommand({
      OpenIDConnectProviderArn: arn,
      ClientID: audience,
    }),
  );
}

/** IAM takes only the whole list, so what changed since `loaded` goes on top of the current one. */
export async function setThumbprints(
  context: IamContext,
  arn: string,
  thumbprints: string[],
  loaded?: string[],
): Promise<void> {
  const ThumbprintList = loaded
    ? mergeList(
        'The thumbprints',
        { current: (await getOidcProvider(context, arn)).thumbprints, edited: thumbprints, loaded },
        { fewest: 1, most: MAX_THUMBPRINTS },
      )
    : thumbprints;
  await context.iam().send(
    new UpdateOpenIDConnectProviderThumbprintCommand({
      OpenIDConnectProviderArn: arn,
      ThumbprintList,
    }),
  );
}

export async function setIdentityProviderTags(
  context: IamContext,
  arn: string,
  change: TagsChange,
): Promise<void> {
  const { type, tags: current } = await getIdentityProvider(context, arn);
  const client = context.iam();
  if (type === 'SAML') {
    await saveTags(current, change, {
      remove: (keys) =>
        client.send(new UntagSAMLProviderCommand({ SAMLProviderArn: arn, TagKeys: keys })),
      set: (tags) =>
        client.send(new TagSAMLProviderCommand({ SAMLProviderArn: arn, Tags: toTagList(tags) })),
    });
    return;
  }
  const provider = { OpenIDConnectProviderArn: arn };
  await saveTags(current, change, {
    remove: (keys) =>
      client.send(new UntagOpenIDConnectProviderCommand({ ...provider, TagKeys: keys })),
    set: (tags) =>
      client.send(new TagOpenIDConnectProviderCommand({ ...provider, Tags: toTagList(tags) })),
  });
}

export async function deleteIdentityProvider(context: IamContext, arn: string): Promise<void> {
  if (identityProviderType(arn) === 'SAML') {
    await context.iam().send(new DeleteSAMLProviderCommand({ SAMLProviderArn: arn }));
    return;
  }
  await context
    .iam()
    .send(new DeleteOpenIDConnectProviderCommand({ OpenIDConnectProviderArn: arn }));
}
