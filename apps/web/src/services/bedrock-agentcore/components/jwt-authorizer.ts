import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import type { RadioGroupProps } from '@cloudscape-design/components/radio-group';

import { EMPTY_VALUE } from '../../../config';
import { type FieldTexts, named } from './rebase-form';
import { formatList, splitList } from './value-lists';

const DISCOVERY_URL_PATTERN = /^https?:\/\/.+\/\.well-known\/openid-configuration$/;

/** A claim that a token must have, for example team EQUALS support. */
export interface CustomClaim {
  name: string;
  valueType: string;
  operator: string;
  values: string[];
}

export interface JwtAuthorizerInput {
  discoveryUrl: string;
  allowedAudiences: string[];
  allowedClients: string[];
  allowedScopes: string[];
}

/** Who may call a gateway or an agent: AWS identities, or callers with a token. */
export type AuthorizerInput = { type: 'AWS_IAM' } | ({ type: 'CUSTOM_JWT' } & JwtAuthorizerInput);

/** The JWT authorizer of a gateway or an agent. */
export interface JwtAuthorizer extends JwtAuthorizerInput {
  /** The forms have no field for claims: they show and keep the stored ones. */
  customClaims: CustomClaim[];
}

/** The lists are comma-separated. */
export interface JwtFormValues {
  discoveryUrl: string;
  allowedAudiences: string;
  allowedClients: string;
  allowedScopes: string;
}

export const JWT_FIELDS = [
  'discoveryUrl',
  'allowedAudiences',
  'allowedClients',
  'allowedScopes',
] as const satisfies (keyof JwtFormValues)[];

export const JWT_TEXTS: FieldTexts<JwtFormValues> = {
  discoveryUrl: named('Discovery URL'),
  allowedAudiences: named('Allowed audiences'),
  allowedClients: named('Allowed clients'),
  allowedScopes: named('Allowed scopes'),
};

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
  };
}

export function toJwtAuthorizerInput(values: JwtFormValues): JwtAuthorizerInput {
  return {
    discoveryUrl: values.discoveryUrl.trim(),
    allowedAudiences: splitList(values.allowedAudiences),
    allowedClients: splitList(values.allowedClients),
    allowedScopes: splitList(values.allowedScopes),
  };
}

/** `keptClaims` are the stored claims: a token that has to meet one is limited already. */
export function validateJwt(
  values: JwtFormValues,
  keptClaims: readonly CustomClaim[] = [],
): JwtFormErrors {
  const input = toJwtAuthorizerInput(values);
  const isLimited =
    input.allowedAudiences.length > 0 ||
    input.allowedClients.length > 0 ||
    input.allowedScopes.length > 0 ||
    keptClaims.length > 0;
  return {
    discoveryUrl: DISCOVERY_URL_PATTERN.test(input.discoveryUrl)
      ? null
      : 'Enter a URL that ends in /.well-known/openid-configuration.',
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

export function authorizerText(type: string): string {
  return `Inbound authorization ${formatAuthorizer(type)}`;
}

/** The rows of a details page. */
export function jwtAuthorizerItems(jwt: JwtAuthorizer): KeyValuePairsProps.Item[] {
  return [
    { label: 'Discovery URL', value: jwt.discoveryUrl },
    { label: 'Allowed audiences', value: formatList(jwt.allowedAudiences) },
    { label: 'Allowed clients', value: formatList(jwt.allowedClients) },
    { label: 'Allowed scopes', value: formatList(jwt.allowedScopes) },
    { label: 'Required claims', value: formatList(jwt.customClaims.map(formatCustomClaim)) },
  ];
}
