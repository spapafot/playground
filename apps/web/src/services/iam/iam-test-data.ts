import { groupApiPath, policyApiPath, roleApiPath, userApiPath } from './iam-api';
import type {
  AccessKeyDetail,
  AttachedPolicy,
  GroupSummary,
  PolicyDetail,
  PolicySummary,
  PolicyVersionSummary,
  RoleDetail,
  RoleSummary,
  UserDetail,
  UserSummary,
} from './iam-types';

const ACCOUNT_ID = '000000000000';
const CREATED_AT = '2026-11-14T10:00:00.000Z';
const AWS_POLICY_CREATED_AT = '2015-04-09T15:03:43.000Z';

export const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});

export const LOGS_POLICY_DOCUMENT = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 'logs:*', Resource: '*' }],
});

export function roleArnFor(roleName: string): string {
  return `arn:aws:iam::${ACCOUNT_ID}:role/${roleName}`;
}

export function customerPolicyArnFor(policyName: string): string {
  return `arn:aws:iam::${ACCOUNT_ID}:policy/${policyName}`;
}

export function awsPolicyArnFor(policyName: string, path = '/'): string {
  return `arn:aws:iam::aws:policy${path}${policyName}`;
}

export function userArnFor(userName: string): string {
  return `arn:aws:iam::${ACCOUNT_ID}:user/${userName}`;
}

export function groupArnFor(groupName: string): string {
  return `arn:aws:iam::${ACCOUNT_ID}:group/${groupName}`;
}

/** Full /api paths, as the fetch stub of mockApi sees them. */
export const iamApiUrls = {
  summary: '/api/iam/summary',
  roles: '/api/iam/roles',
  role: (roleName: string) => `/api${roleApiPath(roleName)}`,
  policies: '/api/iam/policies',
  policy: (policyArn: string) => `/api${policyApiPath(policyArn)}`,
  users: '/api/iam/users',
  user: (userName: string) => `/api${userApiPath(userName)}`,
  groups: '/api/iam/groups',
  group: (groupName: string) => `/api${groupApiPath(groupName)}`,
};

export function createRoleSummary(
  roleName: string,
  overrides: Partial<RoleSummary> = {},
): RoleSummary {
  return {
    roleName,
    roleId: `AROA${roleName.toUpperCase()}`,
    arn: roleArnFor(roleName),
    path: '/',
    description: null,
    createDate: CREATED_AT,
    maxSessionDuration: 3600,
    trustedEntities: ['AWS Service: lambda'],
    isServiceLinked: false,
    lastUsedDate: null,
    ...overrides,
  };
}

export function createRoleDetail(
  roleName: string,
  overrides: Partial<RoleDetail> = {},
): RoleDetail {
  return {
    ...createRoleSummary(roleName),
    trustPolicy: LAMBDA_TRUST_POLICY,
    tags: {},
    permissionsBoundaryArn: null,
    instanceProfileArns: [],
    ...overrides,
  };
}

export function createCustomerPolicy(
  policyName: string,
  overrides: Partial<PolicySummary> = {},
): PolicySummary {
  return {
    policyName,
    policyId: `ANPA${policyName.toUpperCase()}`,
    arn: customerPolicyArnFor(policyName),
    path: '/',
    type: 'Customer managed',
    description: null,
    attachmentCount: 0,
    permissionsBoundaryUsageCount: 0,
    defaultVersionId: 'v1',
    isAttachable: true,
    createDate: CREATED_AT,
    updateDate: CREATED_AT,
    ...overrides,
  };
}

export function createAwsPolicy(
  policyName: string,
  overrides: Partial<PolicySummary> = {},
): PolicySummary {
  const path = overrides.path ?? '/';
  return createCustomerPolicy(policyName, {
    arn: awsPolicyArnFor(policyName, path),
    type: path === '/job-function/' ? 'AWS managed - job function' : 'AWS managed',
    createDate: AWS_POLICY_CREATED_AT,
    updateDate: AWS_POLICY_CREATED_AT,
    ...overrides,
  });
}

export function createPolicyDetail(
  policy: PolicySummary,
  overrides: Partial<PolicyDetail> = {},
): PolicyDetail {
  return { ...policy, document: LOGS_POLICY_DOCUMENT, tags: {}, ...overrides };
}

export function createPolicyVersion(
  versionId: string,
  isDefaultVersion = false,
): PolicyVersionSummary {
  return { versionId, isDefaultVersion, createDate: CREATED_AT };
}

export function createAttachedPolicy(
  policy: PolicySummary,
  overrides: Partial<AttachedPolicy> = {},
): AttachedPolicy {
  return {
    policyName: policy.policyName,
    policyArn: policy.arn,
    type: policy.type,
    attachmentCount: 1,
    viaGroupName: null,
    ...overrides,
  };
}

export function createInlinePolicy(policyName: string): AttachedPolicy {
  return {
    policyName,
    policyArn: null,
    type: 'Customer inline',
    attachmentCount: null,
    viaGroupName: null,
  };
}

export function createUserSummary(
  userName: string,
  overrides: Partial<UserSummary> = {},
): UserSummary {
  return {
    userName,
    userId: `AIDA${userName.toUpperCase()}`,
    arn: userArnFor(userName),
    path: '/',
    createDate: CREATED_AT,
    passwordLastUsed: null,
    groupNames: [],
    accessKeys: [],
    consoleAccess: false,
    mfaDeviceTypes: [],
    signingCertificateStatuses: [],
    ...overrides,
  };
}

export function createUserDetail(
  userName: string,
  overrides: Partial<UserDetail> = {},
): UserDetail {
  return {
    ...createUserSummary(userName),
    tags: {},
    permissionsBoundaryArn: null,
    ...overrides,
  };
}

export function createAccessKey(
  accessKeyId: string,
  overrides: Partial<AccessKeyDetail> = {},
): AccessKeyDetail {
  return {
    accessKeyId,
    status: 'Active',
    createDate: CREATED_AT,
    description: null,
    lastUsedDate: null,
    lastUsedRegion: 'N/A',
    lastUsedService: 'N/A',
    ...overrides,
  };
}

export function createGroupSummary(
  groupName: string,
  overrides: Partial<GroupSummary> = {},
): GroupSummary {
  return {
    groupName,
    groupId: `AGPA${groupName.toUpperCase()}`,
    arn: groupArnFor(groupName),
    path: '/',
    createDate: CREATED_AT,
    userNames: [],
    attachedPolicies: [],
    inlinePolicyNames: [],
    ...overrides,
  };
}
