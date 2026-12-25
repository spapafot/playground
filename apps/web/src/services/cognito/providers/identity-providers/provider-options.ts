import { type IdentityProviderDetail, PROVIDER_TYPES, type ProviderType } from '../providers-types';

/** The console's names for each type (convention: the Add page was not captured). */
export const PROVIDER_TYPE_LABELS: Record<ProviderType, string> = {
  Google: 'Google',
  Facebook: 'Facebook',
  LoginWithAmazon: 'Login with Amazon',
  SignInWithApple: 'Sign in with Apple',
  SAML: 'SAML',
  OIDC: 'OpenID Connect (OIDC)',
};

/** How the attribute mapping names the other side ("Map attributes between Google and ..."). */
const MAPPING_PARTY: Record<ProviderType, string> = {
  Google: 'Google',
  Facebook: 'Facebook',
  LoginWithAmazon: 'Login with Amazon',
  SignInWithApple: 'Sign in with Apple',
  SAML: 'your SAML provider',
  OIDC: 'your OpenID Connect provider',
};

const PROVIDER_ATTRIBUTE_LABELS: Record<ProviderType, string> = {
  Google: 'Google attribute',
  Facebook: 'Facebook attribute',
  LoginWithAmazon: 'Login with Amazon attribute',
  SignInWithApple: 'Sign in with Apple attribute',
  SAML: 'SAML attribute',
  OIDC: 'OpenID Connect attribute',
};

/** The header of the container with the type's own settings (convention). */
export const SETUP_HEADERS: Record<ProviderType, string> = {
  Google: 'Set up sign-in with Google',
  Facebook: 'Set up sign-in with Facebook',
  LoginWithAmazon: 'Set up sign-in with Login with Amazon',
  SignInWithApple: 'Set up sign-in with Apple',
  SAML: 'Set up SAML federation with this user pool',
  OIDC: 'Set up OIDC federation with this user pool',
};

export const TILE_DESCRIPTIONS: Record<ProviderType, string> = {
  Google: 'Sign in with a Google account.',
  Facebook: 'Sign in with a Facebook account.',
  LoginWithAmazon: 'Sign in with an Amazon account.',
  SignInWithApple: 'Sign in with an Apple ID.',
  SAML: 'Federate with a SAML 2.0 identity provider, such as your corporate directory.',
  OIDC: 'Federate with an OpenID Connect identity provider.',
};

/** Cognito names social providers after their type; SAML and OIDC providers take a name. */
export const NAMED_PROVIDER_TYPES: readonly ProviderType[] = ['SAML', 'OIDC'];

export function isProviderType(value: string): value is ProviderType {
  return (PROVIDER_TYPES as readonly string[]).includes(value);
}

export function isNamedProviderType(type: ProviderType): boolean {
  return NAMED_PROVIDER_TYPES.includes(type);
}

export function providerTypeLabel(type: string): string {
  return isProviderType(type) ? PROVIDER_TYPE_LABELS[type] : type;
}

export function mappingHeader(type: ProviderType): string {
  return `Map attributes between ${MAPPING_PARTY[type]} and your user pool`;
}

export function providerAttributeLabel(type: string): string {
  return isProviderType(type) ? PROVIDER_ATTRIBUTE_LABELS[type] : 'Identity provider attribute';
}

/** The details page's labels for Cognito's ProviderDetails keys, in the order they are shown. */
const DETAIL_LABELS: Record<string, string> = {
  client_id: 'Client ID',
  team_id: 'Team ID',
  key_id: 'Key ID',
  client_secret: 'Client secret',
  private_key: 'Private key',
  authorize_scopes: 'Authorized scopes',
  attributes_request_method: 'Attribute request method',
  oidc_issuer: 'Issuer URL',
  authorize_url: 'Authorization endpoint',
  token_url: 'Token endpoint',
  attributes_url: 'UserInfo endpoint',
  jwks_uri: 'Jwks_uri endpoint',
  token_request_method: 'Token request method',
  attributes_url_add_attributes: 'Add attributes to the UserInfo request',
  MetadataURL: 'Metadata document endpoint URL',
  IDPSignout: 'Sign-out flow',
  IDPInit: 'IdP-initiated SAML sign-in',
  EncryptedResponses: 'Encrypted SAML assertions',
  RequestSigningAlgorithm: 'Signing algorithm',
};

const MASKED_VALUE = '********';
/** Shown in its own block on the details page, not as a key-value pair. */
export const METADATA_FILE_KEY = 'MetadataFile';

export interface DetailItem {
  key: string;
  label: string;
  value: string;
}

function detailLabel(type: string, key: string): string {
  // Apple calls the client ID its Services ID
  if (type === 'SignInWithApple' && key === 'client_id') return 'Services ID';
  return DETAIL_LABELS[key] ?? key;
}

/**
 * The known keys in the console's order, then any other key Cognito stored, by name. A stored
 * secret shows masked.
 */
export function toDetailItems({
  providerType,
  providerDetails,
  storedSecrets,
}: Pick<
  IdentityProviderDetail,
  'providerType' | 'providerDetails' | 'storedSecrets'
>): DetailItem[] {
  const knownKeys = Object.keys(DETAIL_LABELS);
  const rank = (key: string): number => {
    const index = knownKeys.indexOf(key);
    return index === -1 ? knownKeys.length : index;
  };
  const secrets = storedSecrets.map((key): [string, string] => [key, MASKED_VALUE]);
  return [...Object.entries(providerDetails), ...secrets]
    .filter(([key]) => key !== METADATA_FILE_KEY)
    .sort(([first], [second]) => rank(first) - rank(second) || first.localeCompare(second))
    .map(([key, value]) => ({ key, label: detailLabel(providerType, key), value }));
}
