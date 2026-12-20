import type { IAMClient } from '@aws-sdk/client-iam';
import type { STSClient } from '@aws-sdk/client-sts';
import { createAccountService } from './account/account-service.js';
import { createPoliciesService } from './policies/policies-service.js';
import { createPermissionsService } from './permissions/permissions-service.js';
import { createRolesService } from './roles/roles-service.js';
import { createAccessKeysService } from './access-keys/access-keys-service.js';
import { createUsersService } from './users/users-service.js';
import { createGroupsService } from './groups/groups-service.js';
import type { PrincipalKind } from './iam-mappers.js';
import { createProtectedEntities } from './protected-entities/protected-entities-service.js';

export type { CreateRoleInput, UpdateRoleInput } from './roles/roles-service.js';
export type { CreatePolicyInput } from './policies/policies-service.js';
export type { CreateUserInput, CreateUserResult } from './users/users-service.js';
export type { CreateGroupInput, UpdateGroupInput } from './groups/groups-service.js';
export type { InlinePolicy } from './permissions/permissions-service.js';

/**
 * One object with every IAM operation the routes use. Each area lives in its own folder; this
 * wires the areas that call each other, and checks every change to permissions against the
 * identity Playground signs with (protected-entities-service.ts).
 */
export function createIamService(getClient: () => IAMClient, getSts: () => STSClient) {
  const account = createAccountService(getClient);
  const policies = createPoliciesService(getClient);
  const permissions = createPermissionsService(getClient, policies);
  const roles = createRolesService(getClient, permissions);
  const accessKeys = createAccessKeysService(getClient);
  const users = createUsersService(getClient, { ...policies, ...permissions, ...accessKeys });
  const groups = createGroupsService(getClient, { ...permissions, ...users });
  const guard = createProtectedEntities({ iam: getClient, sts: getSts });

  return {
    getAccountSummary: account.getAccountSummary,
    listPolicies: policies.listPolicies,
    getPolicy: policies.getPolicy,
    createPolicy: policies.createPolicy,
    deletePolicy: async (policyArn: string) => {
      await guard.assertPolicyChangeable(policyArn);
      return policies.deletePolicy(policyArn);
    },
    listPolicyEntities: policies.listPolicyEntities,
    listPolicyVersions: policies.listPolicyVersions,
    getPolicyVersion: policies.getPolicyVersion,
    createPolicyVersion: async (...args: Parameters<typeof policies.createPolicyVersion>) => {
      await guard.assertPolicyChangeable(args[0]);
      return policies.createPolicyVersion(...args);
    },
    setDefaultPolicyVersion: async (policyArn: string, versionId: string) => {
      await guard.assertPolicyChangeable(policyArn);
      return policies.setDefaultPolicyVersion(policyArn, versionId);
    },
    deletePolicyVersion: policies.deletePolicyVersion,
    setPolicyTags: policies.setPolicyTags,
    listPrincipalPolicies: permissions.listPrincipalPolicies,
    attachPolicies: async (kind: PrincipalKind, name: string, policyArns: string[]) => {
      await guard.assertPrincipalChangeable(kind, name);
      return permissions.attachPolicies(kind, name, policyArns);
    },
    detachPolicy: async (kind: PrincipalKind, name: string, policyArn: string) => {
      await guard.assertPrincipalChangeable(kind, name);
      return permissions.detachPolicy(kind, name, policyArn);
    },
    getInlinePolicy: permissions.getInlinePolicy,
    putInlinePolicy: async (
      kind: PrincipalKind,
      name: string,
      policyName: string,
      document: string,
    ) => {
      await guard.assertPrincipalChangeable(kind, name);
      return permissions.putInlinePolicy(kind, name, policyName, document);
    },
    deleteInlinePolicy: async (kind: PrincipalKind, name: string, policyName: string) => {
      await guard.assertPrincipalChangeable(kind, name);
      return permissions.deleteInlinePolicy(kind, name, policyName);
    },
    listRoles: roles.listRoles,
    countRoles: roles.countRoles,
    getRole: roles.getRole,
    createRole: roles.createRole,
    updateRole: roles.updateRole,
    updateTrustPolicy: async (roleName: string, document: string) => {
      await guard.assertRoleChangeable(roleName);
      return roles.updateTrustPolicy(roleName, document);
    },
    setRoleTags: roles.setRoleTags,
    revokeSessions: async (roleName: string, now?: Date) => {
      await guard.assertRoleChangeable(roleName);
      return roles.revokeSessions(roleName, now);
    },
    deleteRole: async (roleName: string) => {
      await guard.assertRoleChangeable(roleName);
      return roles.deleteRole(roleName);
    },
    listUsers: users.listUsers,
    getUser: users.getUser,
    createUser: users.createUser,
    setUserTags: users.setUserTags,
    listUserPolicies: users.listUserPolicies,
    addUserToGroups: async (userName: string, groupNames: string[]) => {
      await guard.assertUsersChangeable([userName]);
      return users.addUserToGroups(userName, groupNames);
    },
    removeUserFromGroup: async (userName: string, groupName: string) => {
      await guard.assertUsersChangeable([userName]);
      return users.removeUserFromGroup(userName, groupName);
    },
    listAccessKeys: accessKeys.listAccessKeys,
    createAccessKey: accessKeys.createAccessKey,
    updateAccessKeyStatus: accessKeys.updateAccessKeyStatus,
    deleteAccessKey: accessKeys.deleteAccessKey,
    deleteUser: async (userName: string) => {
      await guard.assertUsersChangeable([userName]);
      return users.deleteUser(userName);
    },
    listGroups: groups.listGroups,
    getGroup: groups.getGroup,
    createGroup: async (input: Parameters<typeof groups.createGroup>[0]) => {
      await guard.assertUsersChangeable(input.userNames ?? []);
      return groups.createGroup(input);
    },
    updateGroup: groups.updateGroup,
    addUsersToGroup: async (groupName: string, userNames: string[]) => {
      await guard.assertUsersChangeable(userNames);
      return groups.addUsersToGroup(groupName, userNames);
    },
    deleteGroup: async (groupName: string) => {
      await guard.assertGroupChangeable(groupName);
      return groups.deleteGroup(groupName);
    },
  };
}

export type IamService = ReturnType<typeof createIamService>;
