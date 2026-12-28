import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import type { RadioGroupProps } from '@cloudscape-design/components/radio-group';

import { EMPTY_VALUE } from '../../../config';
import type { FieldTexts } from '../../../utils/edited-form';
import { formatList, splitList } from './value-lists';

export const DISCOVERY_URL_ERROR = 'Enter a URL that ends in /.well-known/openid-configuration.';
const DISCOVERY_URL_PATTERN = /^https?:\/\/.+\/\.well-known\/openid-configuration$/;

export function isDiscoveryUrl(url: string): boolean {
  return DISCOVERY_URL_PATTERN.test(url.trim());
}

/** A claim that a token must have, for example team EQUALS support. */
export interface CustomClaim {
  name: string;
  valueType: string;
  operator: string;
  values: string[];
}

/** The form of a gateway has no field for these. It shows them, and saves them as it shows them. */
interface KeptJwtSettings {
  customClaims: CustomClaim[];
  /** Gateway ARNs and names of workload identities: only these may call. */
  allowedGateways: string[];
  /** The scope that clients see for a scope of the token. */
  advertisedScopeMapping: Record<string, string>;
}

/** The JWT authorizer of a gateway or an agent. */
export interface JwtAuthorizer extends KeptJwtSettings {
  discoveryUrl: string;
  allowedAudiences: string[];
  allowedClients: string[];
  allowedScopes: string[];
}

/** Who may call a gateway or an agent: AWS identities, or callers with a token. */
export type AuthorizerInput = { type: 'AWS_IAM' } | ({ type: 'CUSTOM_JWT' } & JwtAuthorizer);

/** The lists are comma-separated. */
export interface JwtFormValues extends KeptJwtSettings {
  discoveryUrl: string;
  allowedAudiences: string;
  allowedClients: string;
  allowedScopes: string;
}

/** They are saved together: a token has to meet all of them. */
export const JWT_FIELDS = [
  'discoveryUrl',
  'allowedAudiences',
  'allowedClients',
  'allowedScopes',
  'customClaims',
  'allowedGateways',
  'advertisedScopeMapping',
] as const satisfies (keyof JwtFormValues)[];

export interface JwtFormErrors {
  discoveryUrl: string | null;
  allowedClients: string | null;
}

export const NO_JWT_ERRORS: JwtFormErrors = { discoveryUrl: null, allowedClients: null };

export function jwtFormValues(jwt: JwtAuthorizer | null): JwtFormValues {
  return {
    discoveryUrl: jwt?.discoveryUrl ?? '',
    allowedAudiences: (jwt?.allowedAudiences ?? []).join(', '),
    allowedClients: (jwt?.allowedClients ?? []).join(', '),
    allowedScopes: (jwt?.allowedScopes ?? []).join(', '),
    customClaims: jwt?.customClaims ?? [],
    allowedGateways: jwt?.allowedGateways ?? [],
    advertisedScopeMapping: jwt?.advertisedScopeMapping ?? {},
  };
}

export function toJwtAuthorizerInput(values: JwtFormValues): JwtAuthorizer {
  return {
    discoveryUrl: values.discoveryUrl.trim(),
    allowedAudiences: splitList(values.allowedAudiences),
    allowedClients: splitList(values.allowedClients),
    allowedScopes: splitList(values.allowedScopes),
    customClaims: values.customClaims,
    allowedGateways: values.allowedGateways,
    advertisedScopeMapping: values.advertisedScopeMapping,
  };
}

/** A token that has to meet a claim, or a caller that has to be a gateway, is limited already. */
export function validateJwt(values: JwtFormValues): JwtFormErrors {
  const input = toJwtAuthorizerInput(values);
  const isLimited =
    input.allowedAudiences.length > 0 ||
    input.allowedClients.length > 0 ||
    input.allowedScopes.length > 0 ||
    input.customClaims.length > 0 ||
    input.allowedGateways.length > 0;
  return {
    discoveryUrl: isDiscoveryUrl(input.discoveryUrl) ? null : DISCOVERY_URL_ERROR,
    allowedClients: isLimited
      ? null
      : 'Enter allowed audiences, allowed clients or allowed scopes.',
  };
}

const OPERATORS: Record<string, string> = {
  EQUALS: 'equals',
  CONTAINS: 'contains',
  CONTAINS_ANY: 'contains any of',
};

/** "team equals support". */
export function formatCustomClaim({ name, operator, values }: CustomClaim): string {
  return `${name} ${OPERATORS[operator] ?? operator} ${values.join(', ')}`;
}

export const AUTHORIZER_OPTIONS: RadioGroupProps.RadioButtonDefinition[] = [
  {
    value: 'AWS_IAM',
    label: 'Use IAM permissions',
    description: 'Callers sign their requests with AWS credentials (SigV4).',
  },
  {
    value: 'CUSTOM_JWT',
    label: 'Use JSON Web Tokens (JWT)',
    description: 'Callers send a token from your identity provider.',
  },
];

const AUTHORIZER_LABELS: Record<string, string> = {
  AWS_IAM: 'IAM permissions',
  CUSTOM_JWT: 'JSON Web Tokens (JWT)',
  NONE: 'No authorization',
  AUTHENTICATE_ONLY: 'Authentication only',
};

export function formatAuthorizer(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return AUTHORIZER_LABELS[type] ?? type;
}

export function formatCustomClaims(claims: readonly CustomClaim[]): string {
  return claims.map(formatCustomClaim).join('; ');
}

/** "read as orders/read". */
export function formatAdvertisedScopes(mapping: Readonly<Record<string, string>>): string {
  return Object.entries(mapping)
    .map(([scope, advertised]) => `${scope} as ${advertised}`)
    .join(', ');
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeAuthorizer(type: string, values: JwtFormValues): FieldTexts {
  const jwt = type === 'CUSTOM_JWT' ? values : jwtFormValues(null);
  return {
    'Inbound Auth': formatAuthorizer(type),
    'Discovery URL': jwt.discoveryUrl,
    'Allowed audiences': jwt.allowedAudiences,
    'Allowed clients': jwt.allowedClients,
    'Allowed scopes': jwt.allowedScopes,
    'Required claims': formatCustomClaims(jwt.customClaims),
    'Allowed gateways': jwt.allowedGateways.join(', '),
    'Advertised scopes': formatAdvertisedScopes(jwt.advertisedScopeMapping),
  };
}

/** The rows of a details page. */
export function jwtAuthorizerItems(jwt: JwtAuthorizer): KeyValuePairsProps.Item[] {
  return [
    { label: 'Discovery URL', value: jwt.discoveryUrl },
    { label: 'Allowed audiences', value: formatList(jwt.allowedAudiences) },
    { label: 'Allowed clients', value: formatList(jwt.allowedClients) },
    { label: 'Allowed scopes', value: formatList(jwt.allowedScopes) },
    { label: 'Required claims', value: formatList(jwt.customClaims.map(formatCustomClaim)) },
    { label: 'Allowed gateways', value: formatList(jwt.allowedGateways) },
    {
      label: 'Advertised scopes',
      value: formatAdvertisedScopes(jwt.advertisedScopeMapping) || EMPTY_VALUE,
    },
  ];
}
