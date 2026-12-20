import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { isPolicyArn } from './iam-names';
import { iamApi } from './iam-api';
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

const PRINCIPAL_KEYS: Record<PrincipalKind, 'roles' | 'users' | 'groups'> = {
  role: 'roles',
  user: 'users',
  group: 'groups',
};

export const iamQueryKeys = {
  all: ['iam'] as const,
  summary: ['iam', 'summary'] as const,
  roles: ['iam', 'roles'] as const,
  role: (roleName: string) => ['iam', 'roles', roleName] as const,
  policies: ['iam', 'policies'] as const,
  policy: (policyArn: string) => ['iam', 'policies', policyArn] as const,
  policyEntities: (policyArn: string) => ['iam', 'policies', policyArn, 'entities'] as const,
  policyVersions: (policyArn: string) => ['iam', 'policies', policyArn, 'versions'] as const,
  policyVersion: (policyArn: string, versionId: string) =>
    ['iam', 'policies', policyArn, 'versions', versionId] as const,
  users: ['iam', 'users'] as const,
  user: (userName: string) => ['iam', 'users', userName] as const,
  accessKeys: (userName: string) => ['iam', 'users', userName, 'access-keys'] as const,
  groups: ['iam', 'groups'] as const,
  group: (groupName: string) => ['iam', 'groups', groupName] as const,
  /** Prefix of every query about one role, user or group. */
  principal: (kind: PrincipalKind, name: string) => ['iam', PRINCIPAL_KEYS[kind], name] as const,
  principalPolicies: (kind: PrincipalKind, name: string) =>
    ['iam', PRINCIPAL_KEYS[kind], name, 'policies'] as const,
  inlinePolicy: (kind: PrincipalKind, name: string, policyName: string) =>
    ['iam', PRINCIPAL_KEYS[kind], name, 'inline-policies', policyName] as const,
};

function startsWith(queryKey: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, index) => queryKey[index] === part);
}

/**
 * IAM resources reference each other (attachment counts, memberships, policy lists), so a
 * change refreshes every IAM query. The queries of a resource that was just deleted are left
 * out: refetching them would show "not found" on its page before it navigates away.
 */
async function invalidateIam(queryClient: QueryClient, deletedKeys: QueryKey[] = []) {
  await Promise.all([
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) =>
        startsWith(queryKey, iamQueryKeys.all) &&
        !deletedKeys.some((deletedKey) => startsWith(queryKey, deletedKey)),
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

export interface BatchResult<Item> {
  succeeded: Item[];
  failures: { item: Item; error: ApiError }[];
}

/** Runs the action for each item in turn and reports which ones failed instead of stopping. */
export async function runEach<Item>(
  items: Item[],
  action: (item: Item) => Promise<void>,
): Promise<BatchResult<Item>> {
  const result: BatchResult<Item> = { succeeded: [], failures: [] };
  for (const item of items) {
    try {
      await action(item);
      result.succeeded.push(item);
    } catch (error) {
      result.failures.push({ item, error: toApiError(error) });
    }
  }
  return result;
}

/** A mutation that refreshes the IAM queries once it settles, whatever the outcome. */
export function useIamMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
  deletedKeys?: (variables: Variables) => QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    // Also after a failure: a batch may have changed some resources before one failed
    onSettled: (_result, _error, variables) => invalidateIam(queryClient, deletedKeys?.(variables)),
  });
}

// Queries

export function useAccountSummary(): UseQueryResult<AccountSummary, ApiError> {
  return useQuery<AccountSummary, ApiError>({
    queryKey: iamQueryKeys.summary,
    queryFn: iamApi.getAccountSummary,
  });
}

export function useRoles(): UseQueryResult<RoleSummary[], ApiError> {
  return useQuery<RoleSummary[], ApiError>({
    queryKey: iamQueryKeys.roles,
    queryFn: iamApi.listRoles,
  });
}

export function useRole(roleName: string): UseQueryResult<RoleDetail, ApiError> {
  return useQuery<RoleDetail, ApiError>({
    queryKey: iamQueryKeys.role(roleName),
    queryFn: () => iamApi.getRole(roleName),
  });
}

export function usePrincipalPolicies(
  kind: PrincipalKind,
  name: string,
): UseQueryResult<AttachedPolicy[], ApiError> {
  return useQuery<AttachedPolicy[], ApiError>({
    queryKey: iamQueryKeys.principalPolicies(kind, name),
    queryFn: () => iamApi.listPrincipalPolicies(kind, name),
  });
}

export function useInlinePolicy(
  kind: PrincipalKind,
  name: string,
  policyName: string,
  enabled = true,
): UseQueryResult<InlinePolicy, ApiError> {
  return useQuery<InlinePolicy, ApiError>({
    queryKey: iamQueryKeys.inlinePolicy(kind, name, policyName),
    queryFn: () => iamApi.getInlinePolicy(kind, name, policyName),
    enabled,
  });
}

export function usePolicies(): UseQueryResult<PolicySummary[], ApiError> {
  return useQuery<PolicySummary[], ApiError>({
    queryKey: iamQueryKeys.policies,
    queryFn: iamApi.listPolicies,
  });
}

export function usePolicy(policyArn: string): UseQueryResult<PolicyDetail, ApiError> {
  return useQuery<PolicyDetail, ApiError>({
    queryKey: iamQueryKeys.policy(policyArn),
    queryFn: () => iamApi.getPolicy(policyArn),
    enabled: isPolicyArn(policyArn),
  });
}

export function usePolicyEntities(policyArn: string): UseQueryResult<PolicyEntity[], ApiError> {
  return useQuery<PolicyEntity[], ApiError>({
    queryKey: iamQueryKeys.policyEntities(policyArn),
    queryFn: () => iamApi.listPolicyEntities(policyArn),
  });
}

export function usePolicyVersions(
  policyArn: string,
): UseQueryResult<PolicyVersionSummary[], ApiError> {
  return useQuery<PolicyVersionSummary[], ApiError>({
    queryKey: iamQueryKeys.policyVersions(policyArn),
    queryFn: () => iamApi.listPolicyVersions(policyArn),
  });
}

export function usePolicyVersion(
  policyArn: string,
  versionId: string,
  enabled = true,
): UseQueryResult<PolicyVersionDetail, ApiError> {
  return useQuery<PolicyVersionDetail, ApiError>({
    queryKey: iamQueryKeys.policyVersion(policyArn, versionId),
    queryFn: () => iamApi.getPolicyVersion(policyArn, versionId),
    enabled,
  });
}

export function useUsers(): UseQueryResult<UserSummary[], ApiError> {
  return useQuery<UserSummary[], ApiError>({
    queryKey: iamQueryKeys.users,
    queryFn: iamApi.listUsers,
  });
}

export function useUser(userName: string): UseQueryResult<UserDetail, ApiError> {
  return useQuery<UserDetail, ApiError>({
    queryKey: iamQueryKeys.user(userName),
    queryFn: () => iamApi.getUser(userName),
  });
}

export function useAccessKeys(userName: string): UseQueryResult<AccessKeyDetail[], ApiError> {
  return useQuery<AccessKeyDetail[], ApiError>({
    queryKey: iamQueryKeys.accessKeys(userName),
    queryFn: () => iamApi.listAccessKeys(userName),
  });
}

export function useGroups(): UseQueryResult<GroupSummary[], ApiError> {
  return useQuery<GroupSummary[], ApiError>({
    queryKey: iamQueryKeys.groups,
    queryFn: iamApi.listGroups,
  });
}

export function useGroup(groupName: string): UseQueryResult<GroupSummary, ApiError> {
  return useQuery<GroupSummary, ApiError>({
    queryKey: iamQueryKeys.group(groupName),
    queryFn: () => iamApi.getGroup(groupName),
  });
}

// Roles

export function useCreateRole() {
  return useIamMutation<RoleDetail, CreateRoleInput>(iamApi.createRole);
}

export function useUpdateTrustPolicy(roleName: string) {
  return useIamMutation<void, string>((document) => iamApi.updateTrustPolicy(roleName, document));
}

export function useUpdateRole(roleName: string) {
  return useIamMutation<void, UpdateRoleInput>((input) => iamApi.updateRole(roleName, input));
}

export function useRevokeRoleSessions(roleName: string) {
  return useIamMutation<void, void>(() => iamApi.revokeRoleSessions(roleName));
}

export function useSetRoleTags(roleName: string) {
  return useIamMutation<void, Record<string, string>>((tags) => iamApi.setRoleTags(roleName, tags));
}

export function useDeleteRoles() {
  return useIamMutation<BatchResult<string>, string[]>(
    (roleNames) => runEach(roleNames, iamApi.deleteRole),
    (roleNames) => roleNames.map(iamQueryKeys.role),
  );
}

// Policies of a role, user or group

export function useAttachPolicies(kind: PrincipalKind, name: string) {
  return useIamMutation<void, string[]>((policyArns) =>
    iamApi.attachPolicies(kind, name, policyArns),
  );
}

/** "Remove" on a Permissions tab: detaches managed policies and deletes inline ones. */
export function usePutInlinePolicy(kind: PrincipalKind, name: string) {
  return useIamMutation<void, { policyName: string; document: string }>(
    ({ policyName, document }) => iamApi.putInlinePolicy(kind, name, policyName, document),
  );
}

export function useRemovePrincipalPolicies(kind: PrincipalKind, name: string) {
  return useIamMutation<BatchResult<AttachedPolicy>, AttachedPolicy[]>((policies) =>
    runEach(policies, (policy) =>
      policy.policyArn === null
        ? iamApi.deleteInlinePolicy(kind, name, policy.policyName)
        : iamApi.detachPolicy(kind, name, policy.policyArn),
    ),
  );
}

// Managed policies

export function useCreatePolicy() {
  return useIamMutation<PolicySummary, CreatePolicyInput>(iamApi.createPolicy);
}

export function useDeletePolicy() {
  return useIamMutation<void, string>(iamApi.deletePolicy, (policyArn) => [
    iamQueryKeys.policy(policyArn),
  ]);
}

export function useSetPolicyTags(policyArn: string) {
  return useIamMutation<void, Record<string, string>>((tags) =>
    iamApi.setPolicyTags(policyArn, tags),
  );
}

export interface PolicyVersionInput {
  document: string;
  setAsDefault: boolean;
}

export function useCreatePolicyVersion(policyArn: string) {
  return useIamMutation<PolicyVersionSummary, PolicyVersionInput>(({ document, setAsDefault }) =>
    iamApi.createPolicyVersion(policyArn, document, setAsDefault),
  );
}

export function useSetDefaultPolicyVersion(policyArn: string) {
  return useIamMutation<void, string>((versionId) =>
    iamApi.setDefaultPolicyVersion(policyArn, versionId),
  );
}

export function useDeletePolicyVersions(policyArn: string) {
  return useIamMutation<BatchResult<string>, string[]>((versionIds) =>
    runEach(versionIds, (versionId) => iamApi.deletePolicyVersion(policyArn, versionId)),
  );
}

export interface PolicyEntityRef {
  kind: PrincipalKind;
  name: string;
}

/** "Detach" on the Entities attached tab, for roles, users and groups alike. */
export function useDetachPolicyFromEntities(policyArn: string) {
  return useIamMutation<BatchResult<PolicyEntityRef>, PolicyEntityRef[]>((entities) =>
    runEach(entities, ({ kind, name }) => iamApi.detachPolicy(kind, name, policyArn)),
  );
}

/** "Attach" on the Entities attached tab: one policy to several roles, users or groups. */
export function useAttachPolicyToEntities(policyArn: string) {
  return useIamMutation<BatchResult<PolicyEntityRef>, PolicyEntityRef[]>((entities) =>
    runEach(entities, ({ kind, name }) => iamApi.attachPolicies(kind, name, [policyArn])),
  );
}

// Users

export function useCreateUser() {
  return useIamMutation<CreateUserResult, CreateUserInput>(iamApi.createUser);
}

export function useDeleteUsers() {
  return useIamMutation<BatchResult<string>, string[]>(
    (userNames) => runEach(userNames, iamApi.deleteUser),
    (userNames) => userNames.map(iamQueryKeys.user),
  );
}

export function useSetUserTags(userName: string) {
  return useIamMutation<void, Record<string, string>>((tags) => iamApi.setUserTags(userName, tags));
}

export function useAddUserToGroups(userName: string) {
  return useIamMutation<void, string[]>((groupNames) =>
    iamApi.addUserToGroups(userName, groupNames),
  );
}

export function useRemoveUserFromGroups(userName: string) {
  return useIamMutation<BatchResult<string>, string[]>((groupNames) =>
    runEach(groupNames, (groupName) => iamApi.removeUserFromGroup(userName, groupName)),
  );
}

export function useCreateAccessKey(userName: string) {
  return useIamMutation<CreatedAccessKey, string | undefined>((description) =>
    iamApi.createAccessKey(userName, description),
  );
}

export interface AccessKeyStatusChange {
  accessKeyId: string;
  status: AccessKeyStatus;
}

export function useUpdateAccessKeyStatus(userName: string) {
  return useIamMutation<void, AccessKeyStatusChange>(({ accessKeyId, status }) =>
    iamApi.updateAccessKeyStatus(userName, accessKeyId, status),
  );
}

export function useDeleteAccessKey(userName: string) {
  return useIamMutation<void, string>((accessKeyId) =>
    iamApi.deleteAccessKey(userName, accessKeyId),
  );
}

// Groups

export function useCreateGroup() {
  return useIamMutation<GroupSummary, CreateGroupInput>(iamApi.createGroup);
}

export function useRenameGroup(groupName: string) {
  return useIamMutation<void, string>(
    (newGroupName) => iamApi.renameGroup(groupName, newGroupName),
    () => [iamQueryKeys.group(groupName)],
  );
}

export function useDeleteGroups() {
  return useIamMutation<BatchResult<string>, string[]>(
    (groupNames) => runEach(groupNames, iamApi.deleteGroup),
    (groupNames) => groupNames.map(iamQueryKeys.group),
  );
}

export function useAddUsersToGroup(groupName: string) {
  return useIamMutation<void, string[]>((userNames) =>
    iamApi.addUsersToGroup(groupName, userNames),
  );
}

export function useRemoveUsersFromGroup(groupName: string) {
  return useIamMutation<BatchResult<string>, string[]>((userNames) =>
    runEach(userNames, (userName) => iamApi.removeUserFromGroup(userName, groupName)),
  );
}
