import type { ConnectedProvider, IdentityPoolDetail, RoleOption } from './identity-pool-types';

export const TEST_IDENTITY_POOL_ID = 'us-east-1:11111111-2222-4333-8444-555555555555';
export const TEST_ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/lc-cog-signed-in';
export const OTHER_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cog-other';
export const TEST_OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/idp.example.com';

export const IDENTITY_POOLS_URL = '/api/cognito/identity-pools';
export const IDENTITY_POOL_URL = `${IDENTITY_POOLS_URL}/${encodeURIComponent(TEST_IDENTITY_POOL_ID)}`;
export const IDENTITY_POOL_PATH = `/cognito/identity-pools/${encodeURIComponent(TEST_IDENTITY_POOL_ID)}`;

export const TEST_ROLES: RoleOption[] = [
  {
    roleName: 'lc-cog-signed-in',
    arn: TEST_ROLE_ARN,
    trustedEntities: ['Identity Provider: cognito-identity.amazonaws.com'],
  },
  { roleName: 'lc-cog-other', arn: OTHER_ROLE_ARN, trustedEntities: ['AWS Service: lambda'] },
];
export const ROLES_ROUTE = { '/api/iam/roles': { body: { roles: TEST_ROLES } } };

/** The role of TEST_ROLE_ARN as IAM answers it, whose trust policy allows the given actions. */
export function trustPolicyRoute(actions: string[]) {
  const trustPolicy = JSON.stringify({ Statement: [{ Effect: 'Allow', Action: actions }] });
  return {
    '/api/iam/roles/lc-cog-signed-in': {
      body: { role: { roleName: 'lc-cog-signed-in', arn: TEST_ROLE_ARN, trustPolicy } },
    },
  };
}

export const GOOGLE_PROVIDER: ConnectedProvider = {
  key: 'accounts.google.com',
  kind: 'google',
  appId: 'google-app',
  roleMapping: null,
  claimMapping: { mode: 'inactive', tags: {} },
};

export const OIDC_PROVIDER: ConnectedProvider = {
  key: TEST_OIDC_ARN,
  kind: 'oidc',
  arn: TEST_OIDC_ARN,
  roleMapping: {
    type: 'Rules',
    ambiguousRoleResolution: 'Deny',
    rules: [{ claim: 'team', matchType: 'StartsWith', value: 'dev', roleArn: OTHER_ROLE_ARN }],
  },
  claimMapping: { mode: 'custom', tags: { team: 'group' } },
};

export function createIdentityPoolDetail(
  overrides: Partial<IdentityPoolDetail> = {},
): IdentityPoolDetail {
  return {
    id: TEST_IDENTITY_POOL_ID,
    name: 'lc-cog-identities',
    arn: `arn:aws:cognito-identity:us-east-1:000000000000:identitypool/${TEST_IDENTITY_POOL_ID}`,
    allowUnauthenticatedIdentities: false,
    allowClassicFlow: false,
    authenticatedRoleArn: TEST_ROLE_ARN,
    unauthenticatedRoleArn: null,
    providers: [GOOGLE_PROVIDER, OIDC_PROVIDER],
    tags: { stage: 'test' },
    ...overrides,
  };
}

export function poolRoute(overrides: Partial<IdentityPoolDetail> = {}) {
  return { [IDENTITY_POOL_URL]: { body: { identityPool: createIdentityPoolDetail(overrides) } } };
}
