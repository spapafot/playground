import type {
  CognitoIdentityProvider,
  GetIdentityPoolRolesResponse,
  IdentityPool,
  RoleMapping as SdkRoleMapping,
  UpdateIdentityPoolCommandInput,
} from '@aws-sdk/client-cognito-identity';

export const AUTHENTICATED_ROLE = 'authenticated';
export const UNAUTHENTICATED_ROLE = 'unauthenticated';

/** The names that SupportedLoginProviders uses for the social providers. */
export const SOCIAL_PROVIDER_DOMAINS = {
  facebook: 'graph.facebook.com',
  google: 'accounts.google.com',
  apple: 'appleid.apple.com',
  amazon: 'www.amazon.com',
  twitter: 'api.twitter.com',
} as const;

export type SocialProviderKind = keyof typeof SOCIAL_PROVIDER_DOMAINS;
export const SOCIAL_PROVIDER_KINDS = Object.keys(SOCIAL_PROVIDER_DOMAINS) as SocialProviderKind[];

/** Twitter's app ID holds both values: "<consumer key>;<consumer secret>". */
const TWITTER_SEPARATOR = ';';
const OIDC_PROVIDER_ARN_PART = ':oidc-provider/';
/** A pool has one custom developer provider at most, so its key does not need the name. */
const DEVELOPER_PROVIDER_KEY = 'developer';

export type AmbiguousRoleResolution = 'AuthenticatedRole' | 'Deny';
export type RuleMatchType = 'Equals' | 'Contains' | 'StartsWith' | 'NotEqual';

export interface RoleRule {
  claim: string;
  matchType: RuleMatchType;
  value: string;
  roleArn: string;
}

/** How a provider's users get a role other than the default authenticated role. */
export interface RoleMapping {
  type: 'Rules' | 'Token';
  ambiguousRoleResolution: AmbiguousRoleResolution;
  /** In the order in which Cognito tries them. Empty for the type "Token". */
  rules: RoleRule[];
}

/** Which claims become principal tags of the session. */
export interface ClaimMapping {
  mode: 'inactive' | 'default' | 'custom';
  /** Tag key to claim. */
  tags: Record<string, string>;
}

/** What names a provider in a pool, without its role and claim mappings. */
export type ProviderDetails =
  | { kind: 'cognito'; userPoolId: string; clientId: string; serverSideTokenCheck: boolean }
  | { kind: SocialProviderKind; appId: string }
  | { kind: 'oidc' | 'saml'; arn: string }
  | { kind: 'developer'; developerProviderName: string };

export type ProviderKind = ProviderDetails['kind'];

export type ConnectedProvider = ProviderDetails & {
  /** Names the provider in the routes of its pool. */
  key: string;
  /** Null when its users get the default authenticated role. */
  roleMapping: RoleMapping | null;
  claimMapping: ClaimMapping;
};

export interface IdentityPoolDetail {
  id: string;
  name: string;
  arn: string;
  allowUnauthenticatedIdentities: boolean;
  allowClassicFlow: boolean;
  authenticatedRoleArn: string | null;
  unauthenticatedRoleArn: string | null;
  providers: ConnectedProvider[];
  tags: Record<string, string>;
}

/** "cognito-idp.us-east-1.amazonaws.com/us-east-1_AbC123"; the pool can be in another Region. */
export function userPoolProviderName(userPoolId: string): string {
  const [region = ''] = userPoolId.split('_');
  return `cognito-idp.${region}.amazonaws.com/${userPoolId}`;
}

function userPoolIdOf(providerName: string): string {
  return providerName.slice(providerName.lastIndexOf('/') + 1);
}

/** The issuer without its scheme, which is how a sign-in names an IAM OIDC provider. */
function oidcIssuerOf(arn: string): string {
  const start = arn.indexOf(OIDC_PROVIDER_ARN_PART);
  return start === -1 ? arn : arn.slice(start + OIDC_PROVIDER_ARN_PART.length);
}

export function providerKey(details: ProviderDetails): string {
  switch (details.kind) {
    case 'cognito':
      return `${userPoolProviderName(details.userPoolId)}:${details.clientId}`;
    case 'oidc':
    case 'saml':
      return details.arn;
    case 'developer':
      return DEVELOPER_PROVIDER_KEY;
    default:
      return SOCIAL_PROVIDER_DOMAINS[details.kind];
  }
}

/**
 * The names a role mapping of the provider can have, the one that Playground writes first. An OIDC
 * provider is found by its issuer when its users sign in, but its ARN is accepted as well. A user
 * pool can be named with and without an app client.
 */
export function roleMappingNames(details: ProviderDetails): string[] {
  switch (details.kind) {
    case 'cognito':
      return [providerKey(details), userPoolProviderName(details.userPoolId)];
    case 'oidc':
      return [oidcIssuerOf(details.arn), details.arn];
    case 'developer':
      return [];
    default:
      return [providerKey(details)];
  }
}

/** The same for its claim mapping, which all app clients of one user pool share. */
export function claimMappingNames(details: ProviderDetails): string[] {
  return details.kind === 'cognito'
    ? [userPoolProviderName(details.userPoolId)]
    : roleMappingNames(details);
}

function toUserPoolProvider(provider: CognitoIdentityProvider): ProviderDetails {
  return {
    kind: 'cognito',
    userPoolId: userPoolIdOf(provider.ProviderName ?? ''),
    clientId: provider.ClientId ?? '',
    serverSideTokenCheck: provider.ServerSideTokenCheck ?? false,
  };
}

/** A Twitter app ID without its secret, which never leaves the API. */
function publicAppId(kind: SocialProviderKind, appId: string): string {
  return kind === 'twitter' ? (appId.split(TWITTER_SEPARATOR)[0] ?? '') : appId;
}

/** The providers of a pool, in the order of the console's list of sources. */
export function toProviderDetails(pool: IdentityPool): ProviderDetails[] {
  const social = SOCIAL_PROVIDER_KINDS.flatMap((kind): ProviderDetails[] => {
    const appId = pool.SupportedLoginProviders?.[SOCIAL_PROVIDER_DOMAINS[kind]];
    return appId === undefined ? [] : [{ kind, appId: publicAppId(kind, appId) }];
  });
  return [
    ...(pool.CognitoIdentityProviders ?? []).map(toUserPoolProvider),
    ...social,
    ...(pool.OpenIdConnectProviderARNs ?? []).map((arn): ProviderDetails => ({
      kind: 'oidc',
      arn,
    })),
    ...(pool.SamlProviderARNs ?? []).map((arn): ProviderDetails => ({ kind: 'saml', arn })),
    ...(pool.DeveloperProviderName
      ? [{ kind: 'developer' as const, developerProviderName: pool.DeveloperProviderName }]
      : []),
  ];
}

export function toRoleMapping(mapping: SdkRoleMapping): RoleMapping {
  return {
    type: mapping.Type === 'Rules' ? 'Rules' : 'Token',
    ambiguousRoleResolution:
      mapping.AmbiguousRoleResolution === 'Deny' ? 'Deny' : 'AuthenticatedRole',
    rules: (mapping.RulesConfiguration?.Rules ?? []).map((rule) => ({
      claim: rule.Claim ?? '',
      matchType: rule.MatchType ?? 'Equals',
      value: rule.Value ?? '',
      roleArn: rule.RoleARN ?? '',
    })),
  };
}

export function toSdkRoleMapping(mapping: RoleMapping): SdkRoleMapping {
  return {
    Type: mapping.type,
    AmbiguousRoleResolution: mapping.ambiguousRoleResolution,
    ...(mapping.type === 'Rules'
      ? {
          RulesConfiguration: {
            Rules: mapping.rules.map((rule) => ({
              Claim: rule.claim,
              MatchType: rule.matchType,
              Value: rule.value,
              RoleARN: rule.roleArn,
            })),
          },
        }
      : {}),
  };
}

export type SdkRoleMappings = NonNullable<GetIdentityPoolRolesResponse['RoleMappings']>;

export function findRoleMapping(
  mappings: SdkRoleMappings | undefined,
  details: ProviderDetails,
): RoleMapping | null {
  const name = roleMappingNames(details).find((candidate) => mappings?.[candidate]);
  const mapping = name === undefined ? undefined : mappings?.[name];
  return mapping ? toRoleMapping(mapping) : null;
}

/**
 * An UpdateIdentityPool request that changes nothing. The tags are left out: they stay as they are
 * then, and a request that carries a tag of AWS itself is refused.
 */
export function toUpdateIdentityPoolInput(pool: IdentityPool): UpdateIdentityPoolCommandInput {
  return {
    IdentityPoolId: pool.IdentityPoolId,
    IdentityPoolName: pool.IdentityPoolName,
    AllowUnauthenticatedIdentities: pool.AllowUnauthenticatedIdentities,
    AllowClassicFlow: pool.AllowClassicFlow,
    SupportedLoginProviders: pool.SupportedLoginProviders,
    DeveloperProviderName: pool.DeveloperProviderName,
    OpenIdConnectProviderARNs: pool.OpenIdConnectProviderARNs,
    CognitoIdentityProviders: pool.CognitoIdentityProviders,
    SamlProviderARNs: pool.SamlProviderARNs,
  };
}

export type PoolProviderMembers = Pick<
  UpdateIdentityPoolCommandInput,
  | 'SupportedLoginProviders'
  | 'DeveloperProviderName'
  | 'OpenIdConnectProviderARNs'
  | 'CognitoIdentityProviders'
  | 'SamlProviderARNs'
>;

/** The pool's provider members without the given provider. */
export function withoutProvider(
  members: PoolProviderMembers,
  details: ProviderDetails,
): PoolProviderMembers {
  switch (details.kind) {
    case 'cognito': {
      const name = userPoolProviderName(details.userPoolId);
      return {
        ...members,
        CognitoIdentityProviders: members.CognitoIdentityProviders?.filter(
          (provider) => provider.ProviderName !== name || provider.ClientId !== details.clientId,
        ),
      };
    }
    case 'oidc':
      return {
        ...members,
        OpenIdConnectProviderARNs: members.OpenIdConnectProviderARNs?.filter(
          (arn) => arn !== details.arn,
        ),
      };
    case 'saml':
      return {
        ...members,
        SamlProviderARNs: members.SamlProviderARNs?.filter((arn) => arn !== details.arn),
      };
    case 'developer':
      return { ...members, DeveloperProviderName: undefined };
    default: {
      const domain = SOCIAL_PROVIDER_DOMAINS[details.kind];
      return {
        ...members,
        SupportedLoginProviders: Object.fromEntries(
          Object.entries(members.SupportedLoginProviders ?? {}).filter(([name]) => name !== domain),
        ),
      };
    }
  }
}

/** The pool's provider members with the given provider added, or changed in its place. */
export function withProvider(
  members: PoolProviderMembers,
  details: ProviderDetails,
): PoolProviderMembers {
  switch (details.kind) {
    case 'cognito': {
      const provider: CognitoIdentityProvider = {
        ProviderName: userPoolProviderName(details.userPoolId),
        ClientId: details.clientId,
        ServerSideTokenCheck: details.serverSideTokenCheck,
      };
      const current = members.CognitoIdentityProviders ?? [];
      const isSame = (other: CognitoIdentityProvider) =>
        other.ProviderName === provider.ProviderName && other.ClientId === provider.ClientId;
      return {
        ...members,
        CognitoIdentityProviders: current.some(isSame)
          ? current.map((other) => (isSame(other) ? provider : other))
          : [...current, provider],
      };
    }
    case 'oidc':
      return {
        ...members,
        OpenIdConnectProviderARNs: [
          ...new Set([...(members.OpenIdConnectProviderARNs ?? []), details.arn]),
        ],
      };
    case 'saml':
      return {
        ...members,
        SamlProviderARNs: [...new Set([...(members.SamlProviderARNs ?? []), details.arn])],
      };
    case 'developer':
      return { ...members, DeveloperProviderName: details.developerProviderName };
    default:
      return {
        ...members,
        SupportedLoginProviders: {
          ...members.SupportedLoginProviders,
          [SOCIAL_PROVIDER_DOMAINS[details.kind]]: details.appId,
        },
      };
  }
}

/** "<consumer key>;<consumer secret>"; without a new secret the stored one stays. */
export function toTwitterAppId(
  consumerKey: string,
  consumerSecret: string | undefined,
  storedAppId: string | undefined,
): string {
  const separatorAt = storedAppId?.indexOf(TWITTER_SEPARATOR) ?? -1;
  const storedSecret = separatorAt === -1 ? '' : (storedAppId ?? '').slice(separatorAt + 1);
  return `${consumerKey}${TWITTER_SEPARATOR}${consumerSecret ?? storedSecret}`;
}

/**
 * Only the mappings of providers that the pool has. Removing a provider leaves its mapping behind,
 * and SetIdentityPoolRoles refuses a request that carries one of a provider that is gone.
 */
export function configuredRoleMappings(
  mappings: SdkRoleMappings | undefined,
  providers: readonly ProviderDetails[],
): SdkRoleMappings {
  const names = new Set(providers.flatMap(roleMappingNames));
  return Object.fromEntries(Object.entries(mappings ?? {}).filter(([name]) => names.has(name)));
}
