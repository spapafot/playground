import {
  type CognitoIdentityProviderClient,
  CreateManagedLoginBrandingCommand,
  CreateTermsCommand,
  CreateUserPoolDomainCommand,
  DeleteManagedLoginBrandingCommand,
  DeleteTermsCommand,
  DeleteUserPoolDomainCommand,
  DescribeManagedLoginBrandingByClientCommand,
  DescribeTermsCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  GetUICustomizationCommand,
  ListTermsCommand,
  type ManagedLoginBrandingType,
  ResourceNotFoundException,
  SetUICustomizationCommand,
  type TermsDescriptionType,
  type TermsType,
  type UICustomizationType,
  UpdateUserPoolDomainCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { updateUserPool } from '../user-pool-update.js';
import { listAppClients } from './app-clients-service.js';

/** 1 is the classic hosted UI, 2 is managed login. */
export type ManagedLoginVersion = 1 | 2;
export type IssuerType = 'ORIGINAL' | 'UPDATED';
export type TermsName = 'terms-of-use' | 'privacy-policy';

export interface PoolDomain {
  /** The prefix of <prefix>.auth.<region>.amazoncognito.com. */
  prefix: string;
  managedLoginVersion: ManagedLoginVersion;
  status: string | null;
}

export interface ManagedLoginStyle {
  managedLoginBrandingId: string;
  clientId: string;
  useCognitoProvidedValues: boolean;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface ManagedLoginStyleListItem extends ManagedLoginStyle {
  clientName: string;
}

export interface TermsDocument {
  termsId: string;
  clientId: string;
  /** Null when the app client no longer exists. */
  clientName: string | null;
  termsName: string;
  termsSource: string;
  enforcement: string;
  /** Language ("cognito:default") to document URL. */
  links: Record<string, string>;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface CreateTermsInput {
  clientId: string;
  termsName: TermsName;
  link: string;
}

export interface UiCustomization {
  /** The classic hosted UI CSS for every app client (ClientId ALL); empty without one. */
  css: string;
  /** The logo itself has a route of its own. */
  hasLogo: boolean;
  lastModifiedDate: string | null;
  /** True when the pool has no domain: the CSS can be neither read nor saved until it does. */
  requiresDomain: boolean;
}

/** ListTerms takes at most 50 per page. */
const TERMS_PAGE_SIZE = 50;
const DEFAULT_LANGUAGE_KEY = 'cognito:default';
const ALL_CLIENTS = 'ALL';
/** What a missing resource answers in Cognito, so the API maps it to 404. */
const NOT_FOUND_STATUS = 400;
const DEFAULT_MANAGED_LOGIN_VERSION: ManagedLoginVersion = 1;

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({
    message,
    $metadata: { httpStatusCode: NOT_FOUND_STATUS },
  });
}

async function getDomainPrefix(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<string | null> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  return UserPool?.Domain ?? null;
}

async function requireDomainPrefix(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<string> {
  const prefix = await getDomainPrefix(client, userPoolId);
  if (!prefix) throw notFound(`User pool ${userPoolId} has no Cognito domain.`);
  return prefix;
}

async function describeDomain(
  client: CognitoIdentityProviderClient,
  prefix: string,
): Promise<PoolDomain | null> {
  const { DomainDescription } = await client.send(
    new DescribeUserPoolDomainCommand({ Domain: prefix }),
  );
  // The emulator answers an empty description for a domain that does not exist
  if (!DomainDescription?.Domain) return null;
  return {
    prefix: DomainDescription.Domain,
    managedLoginVersion: (DomainDescription.ManagedLoginVersion ??
      DEFAULT_MANAGED_LOGIN_VERSION) as ManagedLoginVersion,
    status: DomainDescription.Status ?? null,
  };
}

/** The pool's prefix domain, or null without one. */
export async function getPoolDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<PoolDomain | null> {
  const prefix = await getDomainPrefix(client, userPoolId);
  return prefix ? describeDomain(client, prefix) : null;
}

async function requireDomain(
  client: CognitoIdentityProviderClient,
  prefix: string,
): Promise<PoolDomain> {
  const domain = await describeDomain(client, prefix);
  if (!domain) throw notFound(`Domain ${prefix} does not exist.`);
  return domain;
}

export async function createPoolDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: { prefix: string; managedLoginVersion: ManagedLoginVersion },
): Promise<PoolDomain> {
  await client.send(
    new CreateUserPoolDomainCommand({
      UserPoolId: userPoolId,
      Domain: input.prefix,
      ManagedLoginVersion: input.managedLoginVersion,
    }),
  );
  return requireDomain(client, input.prefix);
}

export async function updatePoolDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  managedLoginVersion: ManagedLoginVersion,
): Promise<PoolDomain> {
  const prefix = await requireDomainPrefix(client, userPoolId);
  await client.send(
    new UpdateUserPoolDomainCommand({
      UserPoolId: userPoolId,
      Domain: prefix,
      ManagedLoginVersion: managedLoginVersion,
    }),
  );
  return requireDomain(client, prefix);
}

export async function deletePoolDomain(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<void> {
  const prefix = await requireDomainPrefix(client, userPoolId);
  await client.send(new DeleteUserPoolDomainCommand({ UserPoolId: userPoolId, Domain: prefix }));
}

export async function updateIssuer(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  issuerType: IssuerType,
): Promise<void> {
  await updateUserPool(client, userPoolId, { IssuerConfiguration: { Type: issuerType } });
}

function toStyle(branding: ManagedLoginBrandingType, clientId: string): ManagedLoginStyle {
  return {
    managedLoginBrandingId: branding.ManagedLoginBrandingId ?? '',
    clientId,
    useCognitoProvidedValues: branding.UseCognitoProvidedValues ?? false,
    creationDate: isoDate(branding.CreationDate),
    lastModifiedDate: isoDate(branding.LastModifiedDate),
  };
}

async function findStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<ManagedLoginBrandingType | null> {
  try {
    const { ManagedLoginBranding } = await client.send(
      new DescribeManagedLoginBrandingByClientCommand({
        UserPoolId: userPoolId,
        ClientId: clientId,
      }),
    );
    return ManagedLoginBranding ?? null;
  } catch (error) {
    // The answer for a client without a style (or one deleted since it was listed)
    if (error instanceof ResourceNotFoundException) return null;
    throw error;
  }
}

/**
 * Cognito has no operation that lists styles, so each app client is asked for its own; a
 * client has at most one.
 */
export async function listStyles(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<ManagedLoginStyleListItem[]> {
  const appClients = await listAppClients(client, userPoolId);
  const styles = await Promise.all(
    appClients.map(async (appClient) => {
      const branding = await findStyle(client, userPoolId, appClient.clientId);
      return branding
        ? { ...toStyle(branding, appClient.clientId), clientName: appClient.clientName }
        : null;
    }),
  );
  return styles.filter((style): style is ManagedLoginStyleListItem => style !== null);
}

export async function createStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
): Promise<ManagedLoginStyle> {
  const { ManagedLoginBranding } = await client.send(
    new CreateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ClientId: clientId,
      UseCognitoProvidedValues: true,
    }),
  );
  if (!ManagedLoginBranding) throw new Error('CreateManagedLoginBranding returned no style.');
  return toStyle(ManagedLoginBranding, clientId);
}

export async function deleteStyle(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  managedLoginBrandingId: string,
): Promise<void> {
  await client.send(
    new DeleteManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: managedLoginBrandingId,
    }),
  );
}

function toTermsDocument(terms: TermsType, clientNames: Map<string, string>): TermsDocument {
  const clientId = terms.ClientId ?? '';
  return {
    termsId: terms.TermsId ?? '',
    clientId,
    clientName: clientNames.get(clientId) ?? null,
    termsName: terms.TermsName ?? '',
    termsSource: terms.TermsSource ?? '',
    enforcement: terms.Enforcement ?? '',
    links: terms.Links ?? {},
    creationDate: isoDate(terms.CreationDate),
    lastModifiedDate: isoDate(terms.LastModifiedDate),
  };
}

async function listTermsDescriptions(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<TermsDescriptionType[]> {
  const descriptions: TermsDescriptionType[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new ListTermsCommand({
        UserPoolId: userPoolId,
        MaxResults: TERMS_PAGE_SIZE,
        NextToken: nextToken,
      }),
    );
    descriptions.push(...(page.Terms ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return descriptions;
}

/** ListTerms leaves out the app client and the links, so each document is described. */
export async function listTerms(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<TermsDocument[]> {
  const [descriptions, appClients] = await Promise.all([
    listTermsDescriptions(client, userPoolId),
    listAppClients(client, userPoolId),
  ]);
  const clientNames = new Map(appClients.map((app) => [app.clientId, app.clientName]));
  return Promise.all(
    descriptions.map(async (description) => {
      const { Terms } = await client.send(
        new DescribeTermsCommand({ UserPoolId: userPoolId, TermsId: description.TermsId }),
      );
      if (!Terms) throw new Error(`DescribeTerms returned no terms ${description.TermsId}.`);
      return toTermsDocument(Terms, clientNames);
    }),
  );
}

/** A link document without enforcement: the only kind managed login shows. */
export async function createTerms(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: CreateTermsInput,
): Promise<TermsDocument> {
  const { Terms } = await client.send(
    new CreateTermsCommand({
      UserPoolId: userPoolId,
      ClientId: input.clientId,
      TermsName: input.termsName,
      TermsSource: 'LINK',
      Enforcement: 'NONE',
      Links: { [DEFAULT_LANGUAGE_KEY]: input.link },
    }),
  );
  if (!Terms) throw new Error('CreateTerms returned no terms document.');
  return toTermsDocument(Terms, new Map());
}

export async function deleteTerms(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  termsId: string,
): Promise<void> {
  await client.send(new DeleteTermsCommand({ UserPoolId: userPoolId, TermsId: termsId }));
}

function toUiCustomization(
  customization: UICustomizationType | undefined,
): Omit<UiCustomization, 'requiresDomain'> {
  return {
    css: customization?.CSS ?? '',
    hasLogo: Boolean(customization?.ImageUrl),
    lastModifiedDate: isoDate(customization?.LastModifiedDate),
  };
}

// GetUICustomization and SetUICustomization refuse a user pool that has no domain
const DOMAIN_REQUIRED_MESSAGE = /existing domain associated with this user pool/i;

function isDomainRequired(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === 'InvalidParameterException' &&
    DOMAIN_REQUIRED_MESSAGE.test(error.message)
  );
}

/** A pool without a domain has no hosted UI, so it has no customization either. */
export async function getUiCustomization(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<UiCustomization> {
  try {
    const { UICustomization } = await client.send(
      new GetUICustomizationCommand({ UserPoolId: userPoolId, ClientId: ALL_CLIENTS }),
    );
    return { ...toUiCustomization(UICustomization), requiresDomain: false };
  } catch (error) {
    if (!isDomainRequired(error)) throw error;
    return { ...toUiCustomization(undefined), requiresDomain: true };
  }
}

/**
 * SetUICustomization keeps the logo when the request has none (probed). `loaded` is the CSS that
 * the form was opened with.
 */
export async function setUiCustomization(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  css: string,
  loaded?: string,
): Promise<UiCustomization> {
  if (loaded !== undefined) {
    const current = await getUiCustomization(client, userPoolId);
    assertLoadedState('The hosted UI customization', loaded, current.css);
  }
  const { UICustomization } = await client.send(
    new SetUICustomizationCommand({ UserPoolId: userPoolId, ClientId: ALL_CLIENTS, CSS: css }),
  );
  return { ...toUiCustomization(UICustomization), requiresDomain: false };
}
