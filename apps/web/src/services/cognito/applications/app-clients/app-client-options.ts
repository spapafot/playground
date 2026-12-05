import { EMPTY_VALUE } from '../../../../config';
import type { ExplicitAuthFlow, OAuthFlow, TokenValidity } from '../applications-types';

/** The user pool directory, as SupportedIdentityProviders names it. */
export const COGNITO_PROVIDER = 'COGNITO';
export const COGNITO_PROVIDER_LABEL = 'Cognito user pool directory';

export const OPENID_SCOPE = 'openid';

interface LabelledOption<Value extends string> {
  value: Value;
  label: string;
  description?: string;
}

/** Labels from the console's app client pages (built without a capture). */
export const AUTH_FLOW_OPTIONS: readonly LabelledOption<ExplicitAuthFlow>[] = [
  {
    value: 'ALLOW_USER_AUTH',
    label: 'Choice-based sign-in',
    description: 'ALLOW_USER_AUTH',
  },
  {
    value: 'ALLOW_USER_SRP_AUTH',
    label: 'Sign in with secure remote password (SRP)',
    description: 'ALLOW_USER_SRP_AUTH',
  },
  {
    value: 'ALLOW_USER_PASSWORD_AUTH',
    label: 'Sign in with username and password',
    description: 'ALLOW_USER_PASSWORD_AUTH',
  },
  {
    value: 'ALLOW_ADMIN_USER_PASSWORD_AUTH',
    label: 'Sign in with server-side administrative credentials',
    description: 'ALLOW_ADMIN_USER_PASSWORD_AUTH',
  },
  {
    value: 'ALLOW_CUSTOM_AUTH',
    label: 'Sign in with custom authentication flows from Lambda triggers',
    description: 'ALLOW_CUSTOM_AUTH',
  },
  {
    value: 'ALLOW_REFRESH_TOKEN_AUTH',
    label: 'Get new user tokens from existing authenticated sessions',
    description: 'ALLOW_REFRESH_TOKEN_AUTH',
  },
];

export const OAUTH_FLOW_OPTIONS: readonly LabelledOption<OAuthFlow>[] = [
  { value: 'code', label: 'Authorization code grant' },
  { value: 'implicit', label: 'Implicit grant' },
  { value: 'client_credentials', label: 'Client credentials' },
];

export const STANDARD_SCOPE_OPTIONS: readonly LabelledOption<string>[] = [
  { value: OPENID_SCOPE, label: 'OpenID' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'profile', label: 'Profile' },
  { value: 'aws.cognito.signin.user.admin', label: 'aws.cognito.signin.user.admin' },
];

/** These standard scopes only work together with openid. */
export const SCOPES_REQUIRING_OPENID: readonly string[] = ['email', 'phone', 'profile'];

function labelOf<Value extends string>(
  options: readonly LabelledOption<Value>[],
  value: string,
): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export function authFlowLabel(flow: string): string {
  return labelOf(AUTH_FLOW_OPTIONS, flow);
}

export function oauthFlowLabel(flow: string): string {
  return labelOf(OAUTH_FLOW_OPTIONS, flow);
}

export function identityProviderLabel(providerName: string): string {
  return providerName === COGNITO_PROVIDER ? COGNITO_PROVIDER_LABEL : providerName;
}

const SINGULAR_UNIT: Record<TokenValidity['unit'], string> = {
  seconds: 'second',
  minutes: 'minute',
  hours: 'hour',
  days: 'day',
};

function formatAmount(value: number, unit: TokenValidity['unit']): string {
  const singular = SINGULAR_UNIT[unit];
  return `${value} ${value === 1 ? singular : `${singular}s`}`;
}

/** "60 minutes", "1 hour", "30 days". */
export function formatTokenValidity(validity: TokenValidity): string {
  return formatAmount(validity.value, validity.unit);
}

export function formatMinutes(minutes: number): string {
  return formatAmount(minutes, 'minutes');
}

export function formatEnabled(enabled: boolean): string {
  return enabled ? 'Enabled' : 'Disabled';
}

export function formatList(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

const MAX_CLIENT_NAME_LENGTH = 128;
const CLIENT_NAME_PATTERN = /^[\w\s+=,.@-]+$/;
const MAX_URL_LENGTH = 1024;
/** Cognito allows plain HTTP only for these hosts, for testing. */
const LOCAL_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

export const CLIENT_NAME_CONSTRAINT =
  'Names are limited to 128 characters or fewer. Names may only contain alphanumeric ' +
  'characters, spaces, and the following special characters: + = , . @ -';

export const RETURN_URL_CONSTRAINT =
  'The length of the return URL must be between 1 and 1024 characters. Valid characters are ' +
  'letters, marks, numbers, symbols, and punctuations. Amazon Cognito requires HTTPS over HTTP ' +
  'except for http://localhost, http://127.0.0.1, or http://[::1] for testing purposes only. ' +
  'App return URLs such as myapp://example are also supported. Must not contain a fragment.';

export function validateClientName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter an app client name.';
  if (trimmed.length > MAX_CLIENT_NAME_LENGTH) {
    return `App client names can have up to ${MAX_CLIENT_NAME_LENGTH} characters.`;
  }
  if (!CLIENT_NAME_PATTERN.test(trimmed)) {
    return 'Use only alphanumeric characters, spaces and + = , . @ -';
  }
  return undefined;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** Cognito's rules for callback and sign-out URLs. */
export function validateAppUrl(value: string): string | undefined {
  const url = value.trim();
  if (!url) return 'Enter a URL.';
  if (url.length > MAX_URL_LENGTH) return `URLs can have up to ${MAX_URL_LENGTH} characters.`;
  const parsed = parseUrl(url);
  if (!parsed) return 'Enter a valid URL, for example https://example.com/callback.';
  if (parsed.hash || url.includes('#')) return 'The URL must not contain a fragment.';
  if (parsed.protocol === 'http:' && !LOCAL_HOSTS.includes(parsed.hostname)) {
    return 'Use HTTPS. HTTP is allowed only for localhost, 127.0.0.1 and [::1].';
  }
  return undefined;
}
