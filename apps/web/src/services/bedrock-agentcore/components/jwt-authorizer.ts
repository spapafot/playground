import { splitList } from './value-lists';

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
