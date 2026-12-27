import { type FieldTexts, reapplyFields } from '../../../../utils/edited-form';
import { formatVendor, OAUTH_VENDOR_LABELS } from '../identity-memory-format';
import {
  type CreateOAuthClientInput,
  OAUTH_VENDORS,
  type OAuthClient,
  type OAuthVendor,
  type UpdateOAuthClientInput,
} from '../identity-memory-types';

const NAME_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const URL_PATTERN = /^https?:\/\/\S+$/;
const MAX_CLIENT_ID_LENGTH = 256;

export const NAME_CONSTRAINT =
  'Up to 128 characters: letters, numbers, hyphens (-) and underscores (_).';
export const CLIENT_SECRET_DESCRIPTION =
  'Stored in AWS Secrets Manager. AgentCore never shows it again.';
export const DISCOVERY_URL_PLACEHOLDER = 'https://<issuer>/.well-known/openid-configuration';

export type DiscoveryType = 'url' | 'metadata';

export interface OAuthClientFormValues {
  name: string;
  /** An OAuthVendor, or the other vendor of a stored client. */
  vendor: string;
  clientId: string;
  clientSecret: string;
  tenantId: string;
  discoveryType: DiscoveryType;
  discoveryUrl: string;
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
}

export type OAuthClientFormErrors = Partial<Record<keyof OAuthClientFormValues, string>>;

export const VENDOR_OPTIONS = OAUTH_VENDORS.map((vendor) => ({
  value: vendor,
  label: OAUTH_VENDOR_LABELS[vendor],
}));

export const EMPTY_OAUTH_CLIENT_FORM: OAuthClientFormValues = {
  name: '',
  vendor: 'GoogleOauth2',
  clientId: '',
  clientSecret: '',
  tenantId: '',
  discoveryType: 'url',
  discoveryUrl: '',
  issuer: '',
  authorizationEndpoint: '',
  tokenEndpoint: '',
};

/** A client that was made elsewhere can have a vendor that the form does not offer. */
export function vendorOptions(storedVendor: string | null) {
  if (!storedVendor || isOAuthVendor(storedVendor)) return VENDOR_OPTIONS;
  return [...VENDOR_OPTIONS, { value: storedVendor, label: formatVendor(storedVendor) }];
}

const OTHER_SETTING_LABELS: Record<string, string> = {
  onBehalfOfTokenExchangeConfig: 'token exchange',
  tokenRefreshConfig: 'token refresh',
  clientAuthenticationMethod: 'client authentication method',
  privateKeyJwtConfig: 'private key JWT',
  privateEndpoint: 'private endpoint',
  privateEndpointOverrides: 'private endpoint overrides',
  certificateConfigurations: 'certificates',
  responseTypes: 'response types',
  tokenEndpointAuthMethods: 'token endpoint authentication methods',
};

/** "token exchange, certificates". */
export function formatOtherSettings(settings: readonly string[]): string {
  return settings.map((setting) => OTHER_SETTING_LABELS[setting] ?? setting).join(', ');
}

function isOAuthVendor(vendor: string | null): vendor is OAuthVendor {
  return OAUTH_VENDORS.some((candidate) => candidate === vendor);
}

/** Microsoft's tenant is part of the discovery URL the emulator fills in. */
function tenantFromDiscoveryUrl(url: string | null): string {
  const match = url?.match(/login\.microsoftonline\.com\/([^/]+)\//);
  return match?.[1] && match[1] !== 'common' ? match[1] : '';
}

/** The edit form starts from what Get returns, which is all but the secret. */
export function formValuesFromClient(client: OAuthClient): OAuthClientFormValues {
  const vendor = client.vendor ?? 'CustomOauth2';
  const metadata = client.authorizationServerMetadata;
  return {
    ...EMPTY_OAUTH_CLIENT_FORM,
    name: client.name,
    vendor,
    clientId: client.clientId ?? '',
    tenantId: vendor === 'MicrosoftOauth2' ? tenantFromDiscoveryUrl(client.discoveryUrl) : '',
    discoveryType: metadata ? 'metadata' : 'url',
    discoveryUrl: vendor === 'CustomOauth2' ? (client.discoveryUrl ?? '') : '',
    issuer: metadata?.issuer ?? '',
    authorizationEndpoint: metadata?.authorizationEndpoint ?? '',
    tokenEndpoint: metadata?.tokenEndpoint ?? '',
  };
}

function urlError(value: string, label: string): string | undefined {
  if (!value.trim()) return `Enter the ${label}.`;
  return URL_PATTERN.test(value.trim())
    ? undefined
    : 'Enter a URL that starts with https:// or http://.';
}

/** Whether a save of the edit form can leave the secret out. */
export function keepsClientSecret(client: OAuthClient, values: OAuthClientFormValues): boolean {
  return !client.needsClientSecret && values.vendor === client.vendor;
}

/** `opened` is the client of the edit form. What it does without, a save can leave out too. */
export function validateOAuthClientForm(
  values: OAuthClientFormValues,
  opened: OAuthClient | null = null,
): OAuthClientFormErrors {
  const needsSecret = !opened || !keepsClientSecret(opened, values);
  const needsClientId = !opened || opened.clientId !== null || opened.vendor !== values.vendor;
  const errors: OAuthClientFormErrors = {};
  if (!values.name) errors.name = 'Enter a name.';
  else if (!NAME_PATTERN.test(values.name)) errors.name = NAME_CONSTRAINT;
  if (needsClientId && !values.clientId.trim()) errors.clientId = 'Enter the client ID.';
  else if (values.clientId.length > MAX_CLIENT_ID_LENGTH) {
    errors.clientId = `Use at most ${MAX_CLIENT_ID_LENGTH} characters.`;
  }
  if (needsSecret && !values.clientSecret) errors.clientSecret = 'Enter the client secret.';
  if (values.vendor !== 'CustomOauth2') return errors;
  if (values.discoveryType === 'url') {
    errors.discoveryUrl = urlError(values.discoveryUrl, 'discovery URL');
  } else {
    errors.issuer = urlError(values.issuer, 'issuer');
    errors.authorizationEndpoint = urlError(values.authorizationEndpoint, 'authorization endpoint');
    errors.tokenEndpoint = urlError(values.tokenEndpoint, 'token endpoint');
  }
  return errors;
}

export function hasOAuthClientFormErrors(errors: OAuthClientFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}

type ProviderInput = Omit<UpdateOAuthClientInput, 'loaded'>;

function toProviderInput(values: OAuthClientFormValues): ProviderInput {
  const input: ProviderInput = { vendor: values.vendor };
  if (values.clientId.trim()) input.clientId = values.clientId.trim();
  if (values.clientSecret) input.clientSecret = values.clientSecret;
  if (values.vendor === 'MicrosoftOauth2' && values.tenantId.trim()) {
    input.tenantId = values.tenantId.trim();
  }
  if (values.vendor !== 'CustomOauth2') return input;
  if (values.discoveryType === 'url') {
    input.discoveryUrl = values.discoveryUrl.trim();
  } else {
    input.authorizationServerMetadata = {
      issuer: values.issuer.trim(),
      authorizationEndpoint: values.authorizationEndpoint.trim(),
      tokenEndpoint: values.tokenEndpoint.trim(),
    };
  }
  return input;
}

export function toUpdateOAuthClientInput(
  opened: OAuthClient,
  values: OAuthClientFormValues,
): UpdateOAuthClientInput {
  return { ...toProviderInput(values), loaded: { updatedAt: opened.updatedAt } };
}

export function toCreateOAuthClientInput(values: OAuthClientFormValues): CreateOAuthClientInput {
  return {
    ...toProviderInput(values),
    name: values.name,
    vendor: values.vendor as OAuthVendor,
    clientId: values.clientId.trim(),
    clientSecret: values.clientSecret,
  };
}

/**
 * A save sends the whole client, so all its fields are one unit: after a change elsewhere they
 * stay as the user sees them once one of them was changed.
 */
const CLIENT_FIELDS = [
  [
    'vendor',
    'clientId',
    'clientSecret',
    'tenantId',
    'discoveryType',
    'discoveryUrl',
    'issuer',
    'authorizationEndpoint',
    'tokenEndpoint',
  ],
] as const satisfies readonly (readonly (keyof OAuthClientFormValues)[])[];

export function reapplyOAuthClientEdits(
  opened: OAuthClientFormValues,
  current: OAuthClientFormValues,
  reopened: OAuthClientFormValues,
): OAuthClientFormValues {
  return reapplyFields(opened, current, reopened, CLIENT_FIELDS);
}

/** Every value that a save replaces, but for the secret, which nobody can read. */
export function describeOAuthClient(values: OAuthClientFormValues): FieldTexts {
  const client = { Provider: formatVendor(values.vendor), 'Client ID': values.clientId };
  if (values.vendor === 'MicrosoftOauth2') return { ...client, 'Tenant ID': values.tenantId };
  if (values.vendor !== 'CustomOauth2') return client;
  if (values.discoveryType === 'url') return { ...client, 'Discovery URL': values.discoveryUrl };
  return {
    ...client,
    Issuer: values.issuer,
    'Authorization endpoint': values.authorizationEndpoint,
    'Token endpoint': values.tokenEndpoint,
  };
}
