import { request } from '../../api/client';
import type {
  AccessKeyDetail,
  AccessKeyStatus,
  AccountSummary,
  AttachedPolicy,
  CreatedAccessKey,
  CreateGroupInput,
  CreatePolicyInput,
  CreateRoleInput,
  CreateUserInput,
  CreateUserResult,
  GroupSummary,
  InlinePolicy,
  PolicyDetail,
  PolicyEntity,
  PolicySummary,
  PolicyVersionDetail,
  PolicyVersionSummary,
  PrincipalKind,
  RoleDetail,
  RoleSummary,
  UpdateRoleInput,
  UserDetail,
  UserSummary,
} from './iam-types';

const PRINCIPAL_COLLECTIONS: Record<PrincipalKind, string> = {
  role: 'roles',
  user: 'users',
  group: 'groups',
};

/** API paths address roles, users and groups by name and policies by ARN, all URL-encoded. */
export function roleApiPath(roleName: string): string {
  return `/iam/roles/${encodeURIComponent(roleName)}`;
}

export function policyApiPath(policyArn: string): string {
  return `/iam/policies/${encodeURIComponent(policyArn)}`;
}

export function userApiPath(userName: string): string {
  return `/iam/users/${encodeURIComponent(userName)}`;
}

export function groupApiPath(groupName: string): string {
  return `/iam/groups/${encodeURIComponent(groupName)}`;
}

export function principalApiPath(kind: PrincipalKind, name: string): string {
  return `/iam/${PRINCIPAL_COLLECTIONS[kind]}/${encodeURIComponent(name)}`;
}

export const iamApi = {
  getAccountSummary: async (): Promise<AccountSummary> =>
    (await request<{ summary: AccountSummary }>('/iam/summary')).summary,

  // Roles

  listRoles: async (): Promise<RoleSummary[]> =>
    (await request<{ roles: RoleSummary[] }>('/iam/roles')).roles,

  getRole: async (roleName: string): Promise<RoleDetail> =>
    (await request<{ role: RoleDetail }>(roleApiPath(roleName))).role,

  createRole: async (input: CreateRoleInput): Promise<RoleDetail> =>
    (await request<{ role: RoleDetail }>('/iam/roles', { method: 'POST', body: input })).role,

  updateTrustPolicy: (roleName: string, document: string): Promise<void> =>
    request<void>(`${roleApiPath(roleName)}/trust-policy`, {
      method: 'PUT',
      body: { document },
    }),

  /** An empty description clears it. */
  updateRole: (roleName: string, input: UpdateRoleInput): Promise<void> =>
    request<void>(roleApiPath(roleName), { method: 'PATCH', body: input }),

  /** Denies everything to the role's sessions issued before now, as the console does. */
  revokeRoleSessions: (roleName: string): Promise<void> =>
    request<void>(`${roleApiPath(roleName)}/revoke-sessions`, { method: 'POST' }),

  setRoleTags: (roleName: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${roleApiPath(roleName)}/tags`, { method: 'PUT', body: { tags } }),

  /** Detaches the role's policies and deletes its inline policies first, like the console. */
  deleteRole: (roleName: string): Promise<void> =>
    request<void>(roleApiPath(roleName), { method: 'DELETE' }),

  // Policies of a role, user or group

  listPrincipalPolicies: async (kind: PrincipalKind, name: string): Promise<AttachedPolicy[]> =>
    (await request<{ policies: AttachedPolicy[] }>(`${principalApiPath(kind, name)}/policies`))
      .policies,

  attachPolicies: (kind: PrincipalKind, name: string, policyArns: string[]): Promise<void> =>
    request<void>(`${principalApiPath(kind, name)}/policies`, {
      method: 'POST',
      body: { policyArns },
    }),

  detachPolicy: (kind: PrincipalKind, name: string, policyArn: string): Promise<void> =>
    request<void>(`${principalApiPath(kind, name)}/policies/${encodeURIComponent(policyArn)}`, {
      method: 'DELETE',
    }),

  getInlinePolicy: async (
    kind: PrincipalKind,
    name: string,
    policyName: string,
  ): Promise<InlinePolicy> =>
    (
      await request<{ policy: InlinePolicy }>(
        `${principalApiPath(kind, name)}/inline-policies/${encodeURIComponent(policyName)}`,
      )
    ).policy,

  /** Creates the inline policy, or replaces the one with the same name. */
  putInlinePolicy: (
    kind: PrincipalKind,
    name: string,
    policyName: string,
    document: string,
  ): Promise<void> =>
    request<void>(
      `${principalApiPath(kind, name)}/inline-policies/${encodeURIComponent(policyName)}`,
      { method: 'PUT', body: { document } },
    ),

  deleteInlinePolicy: (kind: PrincipalKind, name: string, policyName: string): Promise<void> =>
    request<void>(
      `${principalApiPath(kind, name)}/inline-policies/${encodeURIComponent(policyName)}`,
      { method: 'DELETE' },
    ),

  // Managed policies

  listPolicies: async (): Promise<PolicySummary[]> =>
    (await request<{ policies: PolicySummary[] }>('/iam/policies')).policies,

  getPolicy: async (policyArn: string): Promise<PolicyDetail> =>
    (await request<{ policy: PolicyDetail }>(policyApiPath(policyArn))).policy,

  createPolicy: async (input: CreatePolicyInput): Promise<PolicySummary> =>
    (await request<{ policy: PolicySummary }>('/iam/policies', { method: 'POST', body: input }))
      .policy,

  /** Detaches the policy from every entity and deletes its other versions first. */
  deletePolicy: (policyArn: string): Promise<void> =>
    request<void>(policyApiPath(policyArn), { method: 'DELETE' }),

  setPolicyTags: (policyArn: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${policyApiPath(policyArn)}/tags`, { method: 'PUT', body: { tags } }),

  listPolicyEntities: async (policyArn: string): Promise<PolicyEntity[]> =>
    (await request<{ entities: PolicyEntity[] }>(`${policyApiPath(policyArn)}/entities`)).entities,

  listPolicyVersions: async (policyArn: string): Promise<PolicyVersionSummary[]> =>
    (await request<{ versions: PolicyVersionSummary[] }>(`${policyApiPath(policyArn)}/versions`))
      .versions,

  getPolicyVersion: async (policyArn: string, versionId: string): Promise<PolicyVersionDetail> =>
    (
      await request<{ version: PolicyVersionDetail }>(
        `${policyApiPath(policyArn)}/versions/${encodeURIComponent(versionId)}`,
      )
    ).version,

  createPolicyVersion: async (
    policyArn: string,
    document: string,
    setAsDefault: boolean,
  ): Promise<PolicyVersionSummary> =>
    (
      await request<{ version: PolicyVersionSummary }>(`${policyApiPath(policyArn)}/versions`, {
        method: 'POST',
        body: { document, setAsDefault },
      })
    ).version,

  setDefaultPolicyVersion: (policyArn: string, versionId: string): Promise<void> =>
    request<void>(`${policyApiPath(policyArn)}/default-version`, {
      method: 'PUT',
      body: { versionId },
    }),

  deletePolicyVersion: (policyArn: string, versionId: string): Promise<void> =>
    request<void>(`${policyApiPath(policyArn)}/versions/${encodeURIComponent(versionId)}`, {
      method: 'DELETE',
    }),

  // Users

  listUsers: async (): Promise<UserSummary[]> =>
    (await request<{ users: UserSummary[] }>('/iam/users')).users,

  getUser: async (userName: string): Promise<UserDetail> =>
    (await request<{ user: UserDetail }>(userApiPath(userName))).user,

  createUser: (input: CreateUserInput): Promise<CreateUserResult> =>
    request<CreateUserResult>('/iam/users', { method: 'POST', body: input }),

  /** Deletes the user's access keys, group memberships and policies first, like the console. */
  deleteUser: (userName: string): Promise<void> =>
    request<void>(userApiPath(userName), { method: 'DELETE' }),

  setUserTags: (userName: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${userApiPath(userName)}/tags`, { method: 'PUT', body: { tags } }),

  addUserToGroups: (userName: string, groupNames: string[]): Promise<void> =>
    request<void>(`${userApiPath(userName)}/groups`, { method: 'POST', body: { groupNames } }),

  removeUserFromGroup: (userName: string, groupName: string): Promise<void> =>
    request<void>(`${userApiPath(userName)}/groups/${encodeURIComponent(groupName)}`, {
      method: 'DELETE',
    }),

  listAccessKeys: async (userName: string): Promise<AccessKeyDetail[]> =>
    (await request<{ accessKeys: AccessKeyDetail[] }>(`${userApiPath(userName)}/access-keys`))
      .accessKeys,

  createAccessKey: async (userName: string, description?: string): Promise<CreatedAccessKey> =>
    (
      await request<{ accessKey: CreatedAccessKey }>(`${userApiPath(userName)}/access-keys`, {
        method: 'POST',
        body: { description: description || undefined },
      })
    ).accessKey,

  updateAccessKeyStatus: (
    userName: string,
    accessKeyId: string,
    status: AccessKeyStatus,
  ): Promise<void> =>
    request<void>(`${userApiPath(userName)}/access-keys/${encodeURIComponent(accessKeyId)}`, {
      method: 'PATCH',
      body: { status },
    }),

  deleteAccessKey: (userName: string, accessKeyId: string): Promise<void> =>
    request<void>(`${userApiPath(userName)}/access-keys/${encodeURIComponent(accessKeyId)}`, {
      method: 'DELETE',
    }),

  // Groups

  listGroups: async (): Promise<GroupSummary[]> =>
    (await request<{ groups: GroupSummary[] }>('/iam/groups')).groups,

  getGroup: async (groupName: string): Promise<GroupSummary> =>
    (await request<{ group: GroupSummary }>(groupApiPath(groupName))).group,

  createGroup: async (input: CreateGroupInput): Promise<GroupSummary> =>
    (await request<{ group: GroupSummary }>('/iam/groups', { method: 'POST', body: input })).group,

  renameGroup: (groupName: string, newGroupName: string): Promise<void> =>
    request<void>(groupApiPath(groupName), { method: 'PATCH', body: { newGroupName } }),

  /** Removes the members and detaches the policies first, like the console. */
  deleteGroup: (groupName: string): Promise<void> =>
    request<void>(groupApiPath(groupName), { method: 'DELETE' }),

  addUsersToGroup: (groupName: string, userNames: string[]): Promise<void> =>
    request<void>(`${groupApiPath(groupName)}/users`, { method: 'POST', body: { userNames } }),
};
