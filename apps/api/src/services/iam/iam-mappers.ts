import type {
  AccessKeyMetadata,
  AttachedPolicy as SdkAttachedPolicy,
  Group,
  InstanceProfile,
  Policy,
  PolicyVersion as SdkPolicyVersion,
  Role,
  Tag,
  User,
} from '@aws-sdk/client-iam';

export type PolicyType = 'AWS managed' | 'AWS managed - job function' | 'Customer managed';
/** The console's label for a policy embedded in one role, user or group. */
export const INLINE_POLICY_TYPE = 'Customer inline';
export type AttachedPolicyType = PolicyType | typeof INLINE_POLICY_TYPE;
export type PrincipalKind = 'role' | 'user' | 'group';
export type EntityType = 'Role' | 'User' | 'Group';
export type AccessKeyStatus = 'Active' | 'Inactive';

const AWS_MANAGED_ARN_MARKER = ':aws:policy/';
const JOB_FUNCTION_PATH = '/job-function/';
const SERVICE_LINKED_ROLE_PATH_PREFIX = '/aws-service-role/';
const SERVICE_PRINCIPAL_SUFFIX = '.amazonaws.com';
const ARN_SEPARATOR = ':';
/** arn:aws:iam::<account id>:<resource> */
const ACCOUNT_ARN_INDEX = 4;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
export const DEFAULT_MAX_SESSION_DURATION_SECONDS = 3600;

export interface RoleSummary {
  roleName: string;
  roleId: string;
  arn: string;
  path: string;
  description: string | null;
  createDate: string | null;
  maxSessionDuration: number;
  /** One line per principal, as in the console's "Trusted entities" column. */
  trustedEntities: string[];
  isServiceLinked: boolean;
  lastUsedDate: string | null;
}

export interface RoleDetail extends RoleSummary {
  /** The stored trust policy JSON, decoded but otherwise as stored. */
  trustPolicy: string;
  tags: Record<string, string>;
  /** The managed policy that sets the role's maximum permissions, or null. */
  permissionsBoundaryArn: string | null;
  /** The instance profiles that give the role to EC2 instances. */
  instanceProfileArns: string[];
}

export interface PolicySummary {
  policyName: string;
  policyId: string;
  arn: string;
  path: string;
  type: PolicyType;
  /** ListPolicies leaves descriptions out; filled for customer managed policies only. */
  description: string | null;
  attachmentCount: number;
  permissionsBoundaryUsageCount: number;
  defaultVersionId: string;
  isAttachable: boolean;
  createDate: string | null;
  updateDate: string | null;
}

export interface PolicyDetail extends PolicySummary {
  /** The default version's document, decoded. */
  document: string;
  tags: Record<string, string>;
}

export interface PolicyVersionSummary {
  versionId: string;
  isDefaultVersion: boolean;
  createDate: string | null;
}

export interface PolicyVersionDetail extends PolicyVersionSummary {
  document: string;
}

export interface PolicyEntity {
  name: string;
  id: string;
  type: EntityType;
}

export interface PolicyReference {
  policyName: string;
  policyArn: string;
}

export interface AttachedPolicy {
  policyName: string;
  /** Null for inline policies, which have no ARN. */
  policyArn: string | null;
  type: AttachedPolicyType;
  /** Number of entities the managed policy is attached to; null for inline policies. */
  attachmentCount: number | null;
  /** Users only: the group the policy comes from, or null when attached to the user. */
  viaGroupName: string | null;
}

export interface AccessKeySummary {
  accessKeyId: string;
  status: AccessKeyStatus;
  createDate: string | null;
}

export interface AccessKeyDetail extends AccessKeySummary {
  /** The console keeps the description as a user tag keyed by the access key ID. */
  description: string | null;
  lastUsedDate: string | null;
  lastUsedRegion: string | null;
  lastUsedService: string | null;
}

export interface CreatedAccessKey extends AccessKeySummary {
  userName: string;
  secretAccessKey: string;
}

export interface UserSummary {
  userName: string;
  userId: string;
  arn: string;
  path: string;
  createDate: string | null;
  passwordLastUsed: string | null;
  groupNames: string[];
  accessKeys: AccessKeySummary[];
  /** Whether the user has a console password. */
  consoleAccess: boolean;
  /** "Virtual" or "Other" per assigned MFA device. */
  mfaDeviceTypes: string[];
  /** The status of each X.509 signing certificate. */
  signingCertificateStatuses: string[];
}

/** The credentials the Users list shows besides access keys. */
export interface UserCredentialSummary {
  consoleAccess: boolean;
  mfaDeviceTypes: string[];
  signingCertificateStatuses: string[];
}

export const NO_USER_CREDENTIALS: UserCredentialSummary = {
  consoleAccess: false,
  mfaDeviceTypes: [],
  signingCertificateStatuses: [],
};

export interface UserDetail extends UserSummary {
  tags: Record<string, string>;
  /** The managed policy that sets the user's maximum permissions, or null. */
  permissionsBoundaryArn: string | null;
}

export interface GroupSummary {
  groupName: string;
  groupId: string;
  arn: string;
  path: string;
  createDate: string | null;
  userNames: string[];
  attachedPolicies: PolicyReference[];
  inlinePolicyNames: string[];
}

export interface AccountSummary {
  users: number;
  groups: number;
  roles: number;
  policies: number;
  /** SAML and OIDC identity providers. */
  identityProviders: number;
}

function toIsoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

/** IAM returns policy documents URL-encoded, as AWS does. */
export function decodePolicyDocument(document: string | undefined): string {
  if (!document) return '';
  try {
    return decodeURIComponent(document);
  } catch {
    // A document that is not percent-encoded is returned as is
    return document;
  }
}

export function toTagMap(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

export function toTagList(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

export function isAwsManagedPolicyArn(policyArn: string): boolean {
  return policyArn.includes(AWS_MANAGED_ARN_MARKER);
}

export function policyTypeOf(policyArn: string, path: string | undefined): PolicyType {
  if (!isAwsManagedPolicyArn(policyArn)) return 'Customer managed';
  return path === JOB_FUNCTION_PATH ? 'AWS managed - job function' : 'AWS managed';
}

/** The account of an ARN or a bare account ID, or null for anything else. */
function accountIdOf(principal: string): string | null {
  if (ACCOUNT_ID_PATTERN.test(principal)) return principal;
  const accountId = principal.split(ARN_SEPARATOR)[ACCOUNT_ARN_INDEX];
  return accountId && ACCOUNT_ID_PATTERN.test(accountId) ? accountId : null;
}

function asList(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}

function describePrincipal(principal: unknown): string[] {
  if (principal === '*') return ['AWS: *'];
  if (typeof principal !== 'object' || principal === null) return [];
  const entries = principal as Record<string, unknown>;
  return [
    ...asList(entries.Service).map(
      (service) => `AWS Service: ${service.replace(SERVICE_PRINCIPAL_SUFFIX, '')}`,
    ),
    ...asList(entries.AWS).map((awsPrincipal) => {
      const accountId = accountIdOf(awsPrincipal);
      return accountId ? `Account: ${accountId}` : `AWS: ${awsPrincipal}`;
    }),
    ...asList(entries.Federated).map((provider) => `Identity Provider: ${provider}`),
  ];
}

/** The console's "Trusted entities" lines, one per distinct principal in the trust policy. */
export function describeTrustedEntities(trustPolicy: string, isServiceLinked: boolean): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(trustPolicy);
  } catch {
    return [];
  }
  const statements = (parsed as { Statement?: unknown } | null)?.Statement;
  const statementList = Array.isArray(statements) ? statements : [statements];
  const lines = statementList.flatMap((statement) =>
    typeof statement === 'object' && statement !== null
      ? describePrincipal((statement as { Principal?: unknown }).Principal)
      : [],
  );
  const suffix = isServiceLinked ? ' (Service-Linked Role)' : '';
  return [...new Set(lines)].map((line) => `${line}${suffix}`);
}

export function toRoleSummary(role: Role): RoleSummary {
  const path = role.Path ?? '/';
  const isServiceLinked = path.startsWith(SERVICE_LINKED_ROLE_PATH_PREFIX);
  return {
    roleName: role.RoleName ?? '',
    roleId: role.RoleId ?? '',
    arn: role.Arn ?? '',
    path,
    description: emptyToNull(role.Description),
    createDate: toIsoDate(role.CreateDate),
    maxSessionDuration: role.MaxSessionDuration ?? DEFAULT_MAX_SESSION_DURATION_SECONDS,
    trustedEntities: describeTrustedEntities(
      decodePolicyDocument(role.AssumeRolePolicyDocument),
      isServiceLinked,
    ),
    isServiceLinked,
    lastUsedDate: toIsoDate(role.RoleLastUsed?.LastUsedDate),
  };
}

export function toRoleDetail(
  role: Role,
  instanceProfiles: readonly InstanceProfile[] = [],
): RoleDetail {
  return {
    ...toRoleSummary(role),
    trustPolicy: decodePolicyDocument(role.AssumeRolePolicyDocument),
    tags: toTagMap(role.Tags),
    permissionsBoundaryArn: role.PermissionsBoundary?.PermissionsBoundaryArn ?? null,
    instanceProfileArns: instanceProfiles.map((profile) => profile.Arn ?? ''),
  };
}

export function toPolicySummary(policy: Policy): PolicySummary {
  const arn = policy.Arn ?? '';
  return {
    policyName: policy.PolicyName ?? '',
    policyId: policy.PolicyId ?? '',
    arn,
    path: policy.Path ?? '/',
    type: policyTypeOf(arn, policy.Path),
    description: emptyToNull(policy.Description),
    attachmentCount: policy.AttachmentCount ?? 0,
    permissionsBoundaryUsageCount: policy.PermissionsBoundaryUsageCount ?? 0,
    defaultVersionId: policy.DefaultVersionId ?? '',
    isAttachable: policy.IsAttachable ?? true,
    createDate: toIsoDate(policy.CreateDate),
    updateDate: toIsoDate(policy.UpdateDate),
  };
}

export function toPolicyVersionSummary(version: SdkPolicyVersion): PolicyVersionSummary {
  return {
    versionId: version.VersionId ?? '',
    isDefaultVersion: version.IsDefaultVersion ?? false,
    createDate: toIsoDate(version.CreateDate),
  };
}

export function toPolicyVersionDetail(version: SdkPolicyVersion): PolicyVersionDetail {
  return { ...toPolicyVersionSummary(version), document: decodePolicyDocument(version.Document) };
}

export function toPolicyReference(policy: SdkAttachedPolicy): PolicyReference {
  return { policyName: policy.PolicyName ?? '', policyArn: policy.PolicyArn ?? '' };
}

/** A managed policy as listed on a role, user or group, with its attachment count if known. */
export function toAttachedManagedPolicy(
  policy: PolicyReference,
  policiesByArn: ReadonlyMap<string, PolicySummary>,
  viaGroupName: string | null = null,
): AttachedPolicy {
  const known = policiesByArn.get(policy.policyArn);
  return {
    policyName: policy.policyName,
    policyArn: policy.policyArn,
    type: known?.type ?? policyTypeOf(policy.policyArn, undefined),
    attachmentCount: known?.attachmentCount ?? null,
    viaGroupName,
  };
}

export function toAttachedInlinePolicy(
  policyName: string,
  viaGroupName: string | null = null,
): AttachedPolicy {
  return {
    policyName,
    policyArn: null,
    type: INLINE_POLICY_TYPE,
    attachmentCount: null,
    viaGroupName,
  };
}

export function toAccessKeySummary(key: AccessKeyMetadata): AccessKeySummary {
  return {
    accessKeyId: key.AccessKeyId ?? '',
    status: key.Status === 'Inactive' ? 'Inactive' : 'Active',
    createDate: toIsoDate(key.CreateDate),
  };
}

export function toUserSummary(
  user: User,
  groupNames: string[],
  accessKeys: AccessKeySummary[],
  credentials: UserCredentialSummary = NO_USER_CREDENTIALS,
): UserSummary {
  return {
    userName: user.UserName ?? '',
    userId: user.UserId ?? '',
    arn: user.Arn ?? '',
    path: user.Path ?? '/',
    createDate: toIsoDate(user.CreateDate),
    passwordLastUsed: toIsoDate(user.PasswordLastUsed),
    groupNames,
    accessKeys,
    ...credentials,
  };
}

export function toGroupSummary(
  group: Group,
  userNames: string[],
  attachedPolicies: PolicyReference[],
  inlinePolicyNames: string[],
): GroupSummary {
  return {
    groupName: group.GroupName ?? '',
    groupId: group.GroupId ?? '',
    arn: group.Arn ?? '',
    path: group.Path ?? '/',
    createDate: toIsoDate(group.CreateDate),
    userNames,
    attachedPolicies,
    inlinePolicyNames,
  };
}

export function toAccountSummary(summaryMap: Record<string, number> | undefined): AccountSummary {
  return {
    users: summaryMap?.Users ?? 0,
    groups: summaryMap?.Groups ?? 0,
    roles: summaryMap?.Roles ?? 0,
    policies: summaryMap?.Policies ?? 0,
    identityProviders: summaryMap?.Providers ?? 0,
  };
}

export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): { removedKeys: string[]; changedTags: Record<string, string> } {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in desired)),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(([key, value]) => current[key] !== value),
    ),
  };
}
