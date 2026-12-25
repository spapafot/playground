export type SocialProviderKind = 'facebook' | 'google' | 'apple' | 'amazon' | 'twitter';
export type ProviderKind = 'cognito' | SocialProviderKind | 'oidc' | 'saml' | 'developer';
export type RuleMatchType = 'Equals' | 'Contains' | 'StartsWith' | 'NotEqual';
export type AmbiguousRoleResolution = 'AuthenticatedRole' | 'Deny';

export interface IdentityPoolSummary {
  id: string;
  name: string;
}

export interface RoleRule {
  claim: string;
  matchType: RuleMatchType;
  value: string;
  roleArn: string;
}

export interface RoleMapping {
  type: 'Rules' | 'Token';
  ambiguousRoleResolution: AmbiguousRoleResolution;
  rules: RoleRule[];
}

export interface ClaimMapping {
  mode: 'inactive' | 'default' | 'custom';
  /** Tag key to claim. */
  tags: Record<string, string>;
}

export type ProviderDetails =
  | { kind: 'cognito'; userPoolId: string; clientId: string }
  | { kind: SocialProviderKind; appId: string }
  | { kind: 'oidc' | 'saml'; arn: string }
  | { kind: 'developer'; developerProviderName: string };

export type ConnectedProvider = ProviderDetails & {
  /** Names the provider in the routes of its pool. */
  key: string;
  /** Null when its users get the default authenticated role. */
  roleMapping: RoleMapping | null;
  claimMapping: ClaimMapping;
};

export type ProviderInput = ProviderDetails & {
  /** Twitter only. */
  consumerSecret?: string;
  roleMapping?: RoleMapping | null;
  claimMapping?: ClaimMapping;
};

export interface IdentityPoolDetail extends IdentityPoolSummary {
  arn: string;
  allowUnauthenticatedIdentities: boolean;
  allowClassicFlow: boolean;
  authenticatedRoleArn: string | null;
  unauthenticatedRoleArn: string | null;
  providers: ConnectedProvider[];
  tags: Record<string, string>;
}

export type RoleChoice = { mode: 'existing'; roleArn: string } | { mode: 'new'; roleName: string };

export interface CreateIdentityPoolInput {
  name: string;
  allowUnauthenticatedIdentities: boolean;
  allowClassicFlow: boolean;
  authenticatedRole?: RoleChoice;
  unauthenticatedRole?: RoleChoice;
  providers: ProviderInput[];
  tags: Record<string, string>;
}

export interface GuestAccessInput {
  /** Left out, guest access stays on or off as it is now. */
  active?: boolean;
  role?: RoleChoice;
  /** The stored role that the form offered to guests, null for none. */
  loadedRoleArn?: string | null;
}

export interface AppIdChanges {
  appId?: string;
  consumerSecret?: string;
  /** The app ID that the dialog was opened with: Twitter's secret belongs to it. */
  loadedAppId: string;
}

export interface Identity {
  id: string;
  logins: string[];
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface IdentityDetail extends Identity {
  developerUserIdentifiers: string[];
}

export interface IdentitiesPage {
  identities: Identity[];
  nextToken: string | null;
}

export interface RoleOption {
  roleName: string;
  arn: string;
  /** "Identity Provider: cognito-identity.amazonaws.com", as the IAM pages describe them. */
  trustedEntities: string[];
}
