import { OAUTH_VENDOR_LABELS } from '../identity-memory-format';
import {
  OAUTH_VENDORS,
  type CreateOAuthClientInput,
  type OAuthClient,
  type OAuthClientConfigInput,
  type OAuthVendor,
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
  vendor: OAuthVendor;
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

function isOAuthVendor(vendor: string | null): vendor is OAuthVendor {
  return OAUTH_VENDORS.some((candidate) => candidate === vendor);
}

/** Microsoft's tenant is part of the discovery URL the emulator fills in. */
function tenantFromDiscoveryUrl(url: string | null): string {
  const match = url?.match(/login\.microsoftonline\.com\/([^/]+)\//);
  return match?.[1] && match[1] !== 'common' ? match[1] : '';
}

/** The edit form starts from what Get returns; the secret must be entered again. */
export function formValuesFromClient(client: OAuthClient): OAuthClientFormValues {
  const vendor = isOAuthVendor(client.vendor) ? client.vendor : 'CustomOauth2';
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

export function validateOAuthClientForm(values: OAuthClientFormValues): OAuthClientFormErrors {
  const errors: OAuthClientFormErrors = {};
  if (!values.name) errors.name = 'Enter a name.';
  else if (!NAME_PATTERN.test(values.name)) errors.name = NAME_CONSTRAINT;
  if (!values.clientId.trim()) errors.clientId = 'Enter the client ID.';
  else if (values.clientId.length > MAX_CLIENT_ID_LENGTH) {
    errors.clientId = `Use at most ${MAX_CLIENT_ID_LENGTH} characters.`;
  }
  if (!values.clientSecret) errors.clientSecret = 'Enter the client secret.';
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

export function toOAuthClientConfigInput(values: OAuthClientFormValues): OAuthClientConfigInput {
  const input: OAuthClientConfigInput = {
    vendor: values.vendor,
    clientId: values.clientId.trim(),
    clientSecret: values.clientSecret,
  };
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

export function toCreateOAuthClientInput(values: OAuthClientFormValues): CreateOAuthClientInput {
  return { name: values.name, ...toOAuthClientConfigInput(values) };
}
