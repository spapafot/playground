export const COGNITO_BASE_PATH = '/cognito';

const USER_POOLS_PATH = `${COGNITO_BASE_PATH}/user-pools`;
const POOL_PATTERN = `${USER_POOLS_PATH}/:poolId`;

/**
 * The pool pages the side navigation links to, by their path below the pool. The segments
 * copy the console's (/cognito/v2/idp/user-pools/<pool>/user-management/users).
 */
export const POOL_SECTIONS = {
  overview: 'overview',
  appClients: 'applications/app-clients',
  resourceServers: 'applications/resource-servers',
  users: 'user-management/users',
  groups: 'user-management/groups',
  authenticationMethods: 'authentication/authentication-methods',
  signIn: 'authentication/sign-in',
  signUp: 'authentication/sign-up',
  providers: 'authentication/social-and-custom-providers',
  extensions: 'authentication/extensions',
  awsWaf: 'security/aws-waf',
  threatProtection: 'security/threat-protection',
  logStreaming: 'security/log-streaming',
  domain: 'branding/domain',
  managedLogin: 'branding/managed-login',
  messageTemplates: 'branding/message-templates',
  featurePlan: 'settings/feature-plan',
  tags: 'settings/tags',
  userPoolSecurity: 'settings/user-pool-security',
} as const;

export type PoolSection = keyof typeof POOL_SECTIONS;

function poolPath(poolId: string): string {
  return `${USER_POOLS_PATH}/${encodeURIComponent(poolId)}`;
}

/**
 * Shared paths. Each area keeps its own create, detail and edit paths in its folder, built on
 * sectionPattern and section ("/create" after the users page, for example).
 */
export const cognitoPaths = {
  userPools: USER_POOLS_PATH,
  identityPools: `${COGNITO_BASE_PATH}/identity-pools`,
  // Static segments: register these before the :poolId patterns.
  provisionedLimits: `${USER_POOLS_PATH}/provisioned-limits`,
  setUpApplication: `${COGNITO_BASE_PATH}/set-up-your-application`,
  /** Redirects to the overview, so the side navigation's pool name link has its own path. */
  poolPattern: POOL_PATTERN,
  pool: poolPath,
  sectionPattern: (section: PoolSection) => `${POOL_PATTERN}/${POOL_SECTIONS[section]}`,
  section: (poolId: string, section: PoolSection) =>
    `${poolPath(poolId)}/${POOL_SECTIONS[section]}`,
};
