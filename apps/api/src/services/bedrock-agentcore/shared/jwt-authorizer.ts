import { isDeepStrictEqual } from 'node:util';
import type {
  AllowedWorkloadConfiguration,
  AuthorizerConfiguration,
  ClaimMatchOperatorType,
  CustomClaimValidationType,
  InboundTokenClaimValueType,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';

const DISCOVERY_URL_PATTERN = /^https?:\/\/.+\/\.well-known\/openid-configuration$/;
const MAX_VALUE_LENGTH = 256;
const MAX_LIST_LENGTH = 50;

const valueListSchema = z.array(z.string().min(1).max(MAX_VALUE_LENGTH)).max(MAX_LIST_LENGTH);

const customClaimSchema = z.object({
  name: z.string(),
  valueType: z.string(),
  operator: z.string(),
  values: z.array(z.string()),
});

/**
 * A form that has no fields for the claims, the gateways or the advertised scopes sends the ones
 * that it shows. Without them, the stored ones are kept.
 */
export const jwtAuthorizerSchema = z.object({
  discoveryUrl: z
    .string()
    .regex(DISCOVERY_URL_PATTERN, 'Enter a URL that ends in /.well-known/openid-configuration'),
  allowedAudiences: valueListSchema.default([]),
  allowedClients: valueListSchema.default([]),
  allowedScopes: valueListSchema.default([]),
  customClaims: z.array(customClaimSchema).optional(),
  /** Gateway ARNs and names of workload identities: only these may call. */
  allowedGateways: valueListSchema.optional(),
  advertisedScopeMapping: z.record(z.string(), z.string()).optional(),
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
    authorizer.allowedScopes.length > 0 ||
    (authorizer.customClaims ?? []).length > 0 ||
    (authorizer.allowedGateways ?? []).length > 0,
  {
    message: 'Enter allowed audiences, clients, scopes or gateways, or a custom claim',
    path: ['allowedClients'],
  },
);

/** A claim that a token must have, for example team EQUALS support. */
export type CustomClaimDto = z.infer<typeof customClaimSchema>;

export type JwtAuthorizerDto = Required<JwtAuthorizerInput>;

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

const GATEWAY_ARN_PATTERN = /^arn:[^:]+:bedrock-agentcore:[^:]*:[^:]*:gateway\//;

function toAllowedGateways(configuration: AllowedWorkloadConfiguration | undefined): string[] {
  const { hostingEnvironments = [], workloadIdentities = [] } = configuration ?? {};
  return [...hostingEnvironments.map(({ arn }) => arn ?? ''), ...workloadIdentities];
}

/** Undefined without an entry: every caller with a valid token may call then. */
function toAllowedWorkloads(
  allowedGateways: readonly string[],
): AllowedWorkloadConfiguration | undefined {
  if (allowedGateways.length === 0) return undefined;
  const isArn = (entry: string) => GATEWAY_ARN_PATTERN.test(entry);
  return {
    hostingEnvironments: listOrNone(allowedGateways.filter(isArn).map((arn) => ({ arn }))),
    workloadIdentities: listOrNone(allowedGateways.filter((entry) => !isArn(entry))),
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
    allowedGateways: toAllowedGateways(jwt.allowedWorkloadConfiguration),
    advertisedScopeMapping: jwt.advertisedScopeMapping ?? {},
  };
}

/** A claim is compared with several values only by this operator. */
const SEVERAL_VALUES_OPERATOR = 'CONTAINS_ANY';

function toCustomClaim({ name, valueType, operator, values }: CustomClaimDto) {
  return {
    inboundTokenClaimName: name,
    // The service checks both, so a value that is newer than this SDK can be used too
    inboundTokenClaimValueType: valueType as InboundTokenClaimValueType,
    authorizingClaimMatchValue: {
      claimMatchOperator: operator as ClaimMatchOperatorType,
      claimMatchValue:
        operator === SEVERAL_VALUES_OPERATOR
          ? { matchValueStringList: values }
          : { matchValueString: values[0] ?? '' },
    },
  };
}

/** The service refuses an empty list, so a list without entries is left out. */
function listOrNone<Value>(values: Value[]): Value[] | undefined {
  return values.length > 0 ? values : undefined;
}

function mappingOrNone(mapping: Record<string, string>): Record<string, string> | undefined {
  return Object.keys(mapping).length > 0 ? mapping : undefined;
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
  const { customClaims, allowedGateways, advertisedScopeMapping } = input;
  const storedClaims = stored?.customJWTAuthorizer?.customClaims ?? [];
  // A claim that nobody changed goes back as it is, whatever it holds
  const hasOtherClaims =
    customClaims && !isDeepStrictEqual(customClaims, storedClaims.map(toCustomClaimDto));
  const storedWorkloads = stored?.customJWTAuthorizer?.allowedWorkloadConfiguration;
  const hasOtherGateways =
    allowedGateways && !isDeepStrictEqual(allowedGateways, toAllowedGateways(storedWorkloads));
  return {
    customJWTAuthorizer: {
      ...stored?.customJWTAuthorizer,
      ...(hasOtherClaims ? { customClaims: listOrNone(customClaims.map(toCustomClaim)) } : {}),
      ...(hasOtherGateways
        ? { allowedWorkloadConfiguration: toAllowedWorkloads(allowedGateways) }
        : {}),
      ...(advertisedScopeMapping
        ? { advertisedScopeMapping: mappingOrNone(advertisedScopeMapping) }
        : {}),
      discoveryUrl: input.discoveryUrl,
      allowedAudience: listOrNone(input.allowedAudiences),
      allowedClients: listOrNone(input.allowedClients),
      allowedScopes: listOrNone(input.allowedScopes),
    },
  };
}
