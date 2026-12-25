import type {
  AuthorizerConfiguration,
  CustomClaimValidationType,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';

const DISCOVERY_URL_PATTERN = /^https?:\/\/.+\/\.well-known\/openid-configuration$/;
const MAX_VALUE_LENGTH = 256;
const MAX_LIST_LENGTH = 50;

const valueListSchema = z.array(z.string().min(1).max(MAX_VALUE_LENGTH)).max(MAX_LIST_LENGTH);

/** The fields that a form has. The claims and private endpoints of a stored authorizer are kept. */
export const jwtAuthorizerSchema = z.object({
  discoveryUrl: z
    .string()
    .regex(DISCOVERY_URL_PATTERN, 'Enter a URL that ends in /.well-known/openid-configuration'),
  allowedAudiences: valueListSchema.default([]),
  allowedClients: valueListSchema.default([]),
  allowedScopes: valueListSchema.default([]),
});

export type JwtAuthorizerInput = z.infer<typeof jwtAuthorizerSchema>;

/** A claim that a token must have, for example team EQUALS support. */
export interface CustomClaimDto {
  name: string;
  valueType: string;
  operator: string;
  values: string[];
}

export interface JwtAuthorizerDto extends JwtAuthorizerInput {
  customClaims: CustomClaimDto[];
}

function toCustomClaimDto(claim: CustomClaimValidationType): CustomClaimDto {
  const match = claim.authorizingClaimMatchValue;
  const value = match?.claimMatchValue;
  return {
    name: claim.inboundTokenClaimName ?? '',
    valueType: claim.inboundTokenClaimValueType ?? '',
    operator: match?.claimMatchOperator ?? '',
    values:
      value?.matchValueStringList ?? (value?.matchValueString ? [value.matchValueString] : []),
  };
}

export function toJwtAuthorizerDto(
  configuration: AuthorizerConfiguration | undefined,
): JwtAuthorizerDto | null {
  const jwt = configuration?.customJWTAuthorizer;
  if (!jwt) return null;
  return {
    discoveryUrl: jwt.discoveryUrl ?? '',
    allowedAudiences: jwt.allowedAudience ?? [],
    allowedClients: jwt.allowedClients ?? [],
    allowedScopes: jwt.allowedScopes ?? [],
    customClaims: (jwt.customClaims ?? []).map(toCustomClaimDto),
  };
}

/** The service refuses an empty list, so a list without entries is left out. */
function listOrNone(values: string[]): string[] | undefined {
  return values.length > 0 ? values : undefined;
}

/** `stored` is the authorizer that is changed: what a form does not have stays in it. */
export function toJwtAuthorizerConfiguration(
  input: JwtAuthorizerInput,
  stored?: AuthorizerConfiguration,
): AuthorizerConfiguration {
  return {
    customJWTAuthorizer: {
      ...stored?.customJWTAuthorizer,
      discoveryUrl: input.discoveryUrl,
      allowedAudience: listOrNone(input.allowedAudiences),
      allowedClients: listOrNone(input.allowedClients),
      allowedScopes: listOrNone(input.allowedScopes),
    },
  };
}
