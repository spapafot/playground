import type { PrincipalKind } from './iam-types';

export const IAM_BASE_PATH = '/iam';

const ROLES_PATH = `${IAM_BASE_PATH}/roles`;
const POLICIES_PATH = `${IAM_BASE_PATH}/policies`;
const USERS_PATH = `${IAM_BASE_PATH}/users`;
const GROUPS_PATH = `${IAM_BASE_PATH}/groups`;
const ACCOUNT_SETTINGS_PATH = `${IAM_BASE_PATH}/account-settings`;
const IDENTITY_PROVIDERS_PATH = `${IAM_BASE_PATH}/identity-providers`;
const POLICY_SIMULATOR_PATH = `${IAM_BASE_PATH}/policy-simulator`;
const ACCESS_ANALYZER_PATH = `${IAM_BASE_PATH}/access-analyzer`;
const ANALYZERS_PATH = `${ACCESS_ANALYZER_PATH}/analyzers`;
const FINDINGS_PATH = `${ACCESS_ANALYZER_PATH}/findings`;

function analyzerPath(analyzerName: string): string {
  return `${ANALYZERS_PATH}/${encodeURIComponent(analyzerName)}`;
}
/** Opens Create role with this service chosen, for example "?service=ec2". */
export const SERVICE_SEARCH_PARAM = 'service';
/** Opens a detail page on one of its tabs, for example "?tab=security-credentials". */
export const TAB_SEARCH_PARAM = 'tab';

// Names and ARNs may hold characters such as "+", "@", ":" and "/", so every segment is encoded
function rolePath(roleName: string): string {
  return `${ROLES_PATH}/${encodeURIComponent(roleName)}`;
}

function policyPath(policyArn: string): string {
  return `${POLICIES_PATH}/${encodeURIComponent(policyArn)}`;
}

function userPath(userName: string): string {
  return `${USERS_PATH}/${encodeURIComponent(userName)}`;
}

function groupPath(groupName: string): string {
  return `${GROUPS_PATH}/${encodeURIComponent(groupName)}`;
}

function withTab(path: string, tabId: string | undefined): string {
  return tabId ? `${path}?${TAB_SEARCH_PARAM}=${tabId}` : path;
}

export const iamPaths = {
  dashboard: `${IAM_BASE_PATH}/dashboard`,
  roles: ROLES_PATH,
  // "create" is not a valid name for the :name routes; register these patterns before them.
  createRole: `${ROLES_PATH}/create`,
  createServiceRole: (service: string) =>
    `${ROLES_PATH}/create?${SERVICE_SEARCH_PARAM}=${encodeURIComponent(service)}`,
  rolePattern: `${ROLES_PATH}/:name`,
  editTrustPolicyPattern: `${ROLES_PATH}/:name/trust-policy`,
  attachRolePoliciesPattern: `${ROLES_PATH}/:name/attach`,
  createRoleInlinePolicyPattern: `${ROLES_PATH}/:name/inline-policy`,
  setRoleBoundaryPattern: `${ROLES_PATH}/:name/permissions-boundary`,
  policies: POLICIES_PATH,
  createPolicy: `${POLICIES_PATH}/create`,
  policyPattern: `${POLICIES_PATH}/:arn`,
  editPolicyPattern: `${POLICIES_PATH}/:arn/edit`,
  users: USERS_PATH,
  createUser: `${USERS_PATH}/create`,
  userPattern: `${USERS_PATH}/:name`,
  createAccessKeyPattern: `${USERS_PATH}/:name/access-key`,
  addUserToGroupsPattern: `${USERS_PATH}/:name/groups`,
  attachUserPoliciesPattern: `${USERS_PATH}/:name/attach`,
  createUserInlinePolicyPattern: `${USERS_PATH}/:name/inline-policy`,
  assignMfaDevicePattern: `${USERS_PATH}/:name/mfa/assign`,
  setUserBoundaryPattern: `${USERS_PATH}/:name/permissions-boundary`,
  groups: GROUPS_PATH,
  createGroup: `${GROUPS_PATH}/create`,
  groupPattern: `${GROUPS_PATH}/:name`,
  addGroupUsersPattern: `${GROUPS_PATH}/:name/users`,
  attachGroupPoliciesPattern: `${GROUPS_PATH}/:name/attach`,
  createGroupInlinePolicyPattern: `${GROUPS_PATH}/:name/inline-policy`,
  identityProviders: IDENTITY_PROVIDERS_PATH,
  addIdentityProvider: `${IDENTITY_PROVIDERS_PATH}/create`,
  identityProviderPattern: `${IDENTITY_PROVIDERS_PATH}/:arn`,
  identityProvider: (arn: string) => `${IDENTITY_PROVIDERS_PATH}/${encodeURIComponent(arn)}`,
  accountSettings: ACCOUNT_SETTINGS_PATH,
  editPasswordPolicy: `${ACCOUNT_SETTINGS_PATH}/password-policy`,
  policySimulator: POLICY_SIMULATOR_PATH,
  credentialReport: `${IAM_BASE_PATH}/credential-report`,
  /** The side nav group's own link; it opens Resource analysis. */
  accessAnalyzer: ACCESS_ANALYZER_PATH,
  resourceAnalysis: FINDINGS_PATH,
  findingPattern: `${FINDINGS_PATH}/:analyzer/:id`,
  analyzers: ANALYZERS_PATH,
  createAnalyzer: `${ANALYZERS_PATH}/create`,
  analyzerPattern: `${ANALYZERS_PATH}/:name`,
  createArchiveRulePattern: `${ANALYZERS_PATH}/:name/archive-rules/create`,
  editArchiveRulePattern: `${ANALYZERS_PATH}/:name/archive-rules/:rule/edit`,
  /** Resource analysis with an analyzer chosen. */
  analyzerFindings: (analyzerName: string) =>
    `${FINDINGS_PATH}?analyzer=${encodeURIComponent(analyzerName)}`,
  finding: (analyzerName: string, findingId: string) =>
    `${FINDINGS_PATH}/${encodeURIComponent(analyzerName)}/${encodeURIComponent(findingId)}`,
  analyzer: (analyzerName: string, tabId?: string) => withTab(analyzerPath(analyzerName), tabId),
  createArchiveRule: (analyzerName: string) => `${analyzerPath(analyzerName)}/archive-rules/create`,
  editArchiveRule: (analyzerName: string, ruleName: string) =>
    `${analyzerPath(analyzerName)}/archive-rules/${encodeURIComponent(ruleName)}/edit`,
  /** The Policy simulator with an identity chosen, from the Simulate buttons. */
  simulateIdentity: (arn: string) => `${POLICY_SIMULATOR_PATH}?identity=${encodeURIComponent(arn)}`,
  role: (roleName: string, tabId?: string) => withTab(rolePath(roleName), tabId),
  editTrustPolicy: (roleName: string) => `${rolePath(roleName)}/trust-policy`,
  policy: (policyArn: string, tabId?: string) => withTab(policyPath(policyArn), tabId),
  editPolicy: (policyArn: string) => `${policyPath(policyArn)}/edit`,
  user: (userName: string, tabId?: string) => withTab(userPath(userName), tabId),
  createAccessKey: (userName: string) => `${userPath(userName)}/access-key`,
  addUserToGroups: (userName: string) => `${userPath(userName)}/groups`,
  group: (groupName: string, tabId?: string) => withTab(groupPath(groupName), tabId),
  addGroupUsers: (groupName: string) => `${groupPath(groupName)}/users`,
  /** The detail page of a role, user or group. */
  principal: (kind: PrincipalKind, name: string, tabId?: string) => {
    if (kind === 'role') return withTab(rolePath(name), tabId);
    if (kind === 'user') return withTab(userPath(name), tabId);
    return withTab(groupPath(name), tabId);
  },
  /** "Set permissions boundary" of a role or user. */
  setPermissionsBoundary: (kind: 'role' | 'user', name: string) =>
    `${kind === 'role' ? rolePath(name) : userPath(name)}/permissions-boundary`,
  assignMfaDevice: (userName: string) => `${userPath(userName)}/mfa/assign`,
  /** "Add permissions" > "Create inline policy" for a role, user or group. */
  createInlinePolicy: (kind: PrincipalKind, name: string) => {
    if (kind === 'role') return `${rolePath(name)}/inline-policy`;
    if (kind === 'user') return `${userPath(name)}/inline-policy`;
    return `${groupPath(name)}/inline-policy`;
  },
  /** "Add permissions" > "Attach policies" for a role, user or group. */
  attachPolicies: (kind: PrincipalKind, name: string) => {
    if (kind === 'role') return `${rolePath(name)}/attach`;
    if (kind === 'user') return `${userPath(name)}/attach`;
    return `${groupPath(name)}/attach`;
  },
};
