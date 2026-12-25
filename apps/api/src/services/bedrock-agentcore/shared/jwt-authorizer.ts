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

/** Who may call a gateway or an agent: AWS identities, or callers with a token. */
export const authorizerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('AWS_IAM') }),
  jwtAuthorizerSchema.extend({ type: z.literal('CUSTOM_JWT') }),
]);

export type AuthorizerInput = z.infer<typeof authorizerSchema>;

/** AWS asks a JWT authorizer to limit something; the emulator accepts one that limits nothing. */
export const newAuthorizerSchema = authorizerSchema.refine(
  (authorizer) =>
    authorizer.type === 'AWS_IAM' ||
    authorizer.allowedAudiences.length > 0 ||
    authorizer.allowedClients.length > 0 ||
    authorizer.allowedScopes.length > 0,
  {
    message: 'Enter allowed audiences, allowed clients or allowed scopes',
    path: ['allowedClients'],
  },
);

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

/**
 * Nothing for AWS identities, which need no configuration. `stored` is the authorizer that is
 * changed: what a form does not have stays in it.
 */
export function toAuthorizerConfiguration(
  input: AuthorizerInput,
  stored?: AuthorizerConfiguration,
): AuthorizerConfiguration | undefined {
  if (input.type === 'AWS_IAM') return undefined;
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
