/** Mirrors the DTOs of apps/api/src/services/iam/iam-mappers.ts. */

export type PolicyType = 'AWS managed' | 'AWS managed - job function' | 'Customer managed';
export type AttachedPolicyType = PolicyType | 'Customer inline';
/** The three IAM identities that policies attach to. */
export type PrincipalKind = 'role' | 'user' | 'group';
export type EntityType = 'Role' | 'User' | 'Group';
export type AccessKeyStatus = 'Active' | 'Inactive';

export interface RoleSummary {
  roleName: string;
  roleId: string;
  arn: string;
  path: string;
  description: string | null;
  createDate: string | null;
  maxSessionDuration: number;
  trustedEntities: string[];
  isServiceLinked: boolean;
  lastUsedDate: string | null;
}

export interface RoleDetail extends RoleSummary {
  trustPolicy: string;
  tags: Record<string, string>;
  /** The managed policy that sets the role's maximum permissions, or null. */
  permissionsBoundaryArn: string | null;
}

export interface PolicySummary {
  policyName: string;
  policyId: string;
  arn: string;
  path: string;
  type: PolicyType;
  description: string | null;
  attachmentCount: number;
  permissionsBoundaryUsageCount: number;
  defaultVersionId: string;
  isAttachable: boolean;
  createDate: string | null;
  updateDate: string | null;
}

export interface PolicyDetail extends PolicySummary {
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
  /** Null for inline policies. */
  policyArn: string | null;
  type: AttachedPolicyType;
  attachmentCount: number | null;
  /** Users only: the group the policy comes from, or null when attached directly. */
  viaGroupName: string | null;
}

export interface InlinePolicy {
  policyName: string;
  document: string;
}

export interface AccessKeySummary {
  accessKeyId: string;
  status: AccessKeyStatus;
  createDate: string | null;
}

export interface AccessKeyDetail extends AccessKeySummary {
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
}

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
  /** SAML and OpenID Connect identity providers. */
  identityProviders: number;
}

export interface CreateRoleInput {
  roleName: string;
  trustPolicy: string;
  description?: string;
  maxSessionDuration?: number;
  tags?: Record<string, string>;
  policyArns?: string[];
  permissionsBoundaryArn?: string;
  inlinePolicy?: { policyName: string; document: string };
}

export interface UpdateRoleInput {
  description?: string;
  maxSessionDuration?: number;
}

export interface CreatePolicyInput {
  policyName: string;
  document: string;
  description?: string;
  tags?: Record<string, string>;
}

export interface CreateUserInput {
  userName: string;
  tags?: Record<string, string>;
  groupNames?: string[];
  policyArns?: string[];
  permissionsBoundaryArn?: string;
}

export interface CreateGroupInput {
  groupName: string;
  userNames?: string[];
  policyArns?: string[];
}
