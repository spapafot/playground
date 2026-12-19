import type { IAMClient } from '@aws-sdk/client-iam';
import { createAccountService } from './account/account-service.js';
import { createPoliciesService } from './policies/policies-service.js';
import { createPermissionsService } from './permissions/permissions-service.js';
import { createRolesService } from './roles/roles-service.js';
import { createAccessKeysService } from './access-keys/access-keys-service.js';
import { createUsersService } from './users/users-service.js';
import { createGroupsService } from './groups/groups-service.js';

export type { CreateRoleInput, UpdateRoleInput } from './roles/roles-service.js';
export type { CreatePolicyInput } from './policies/policies-service.js';
export type { CreateUserInput, CreateUserResult } from './users/users-service.js';
export type { CreateGroupInput, UpdateGroupInput } from './groups/groups-service.js';
export type { InlinePolicy } from './permissions/permissions-service.js';

/**
 * One object with every IAM operation the routes use. Each area lives in its own folder; this
 * wires the areas that call each other.
 */
export function createIamService(getClient: () => IAMClient) {
  const account = createAccountService(getClient);
  const policies = createPoliciesService(getClient);
  const permissions = createPermissionsService(getClient, policies);
  const roles = createRolesService(getClient, permissions);
  const accessKeys = createAccessKeysService(getClient);
  const users = createUsersService(getClient, { ...policies, ...permissions, ...accessKeys });
  const groups = createGroupsService(getClient, { ...permissions, ...users });

  return {
    getAccountSummary: account.getAccountSummary,
    listPolicies: policies.listPolicies,
    getPolicy: policies.getPolicy,
    createPolicy: policies.createPolicy,
    deletePolicy: policies.deletePolicy,
    listPolicyEntities: policies.listPolicyEntities,
    listPolicyVersions: policies.listPolicyVersions,
    getPolicyVersion: policies.getPolicyVersion,
    createPolicyVersion: policies.createPolicyVersion,
    setDefaultPolicyVersion: policies.setDefaultPolicyVersion,
    deletePolicyVersion: policies.deletePolicyVersion,
    setPolicyTags: policies.setPolicyTags,
    listPrincipalPolicies: permissions.listPrincipalPolicies,
    attachPolicies: permissions.attachPolicies,
    detachPolicy: permissions.detachPolicy,
    getInlinePolicy: permissions.getInlinePolicy,
    putInlinePolicy: permissions.putInlinePolicy,
    deleteInlinePolicy: permissions.deleteInlinePolicy,
    listRoles: roles.listRoles,
    countRoles: roles.countRoles,
    getRole: roles.getRole,
    createRole: roles.createRole,
    updateRole: roles.updateRole,
    updateTrustPolicy: roles.updateTrustPolicy,
    setRoleTags: roles.setRoleTags,
    revokeSessions: roles.revokeSessions,
    deleteRole: roles.deleteRole,
    listUsers: users.listUsers,
    getUser: users.getUser,
    createUser: users.createUser,
    setUserTags: users.setUserTags,
    listUserPolicies: users.listUserPolicies,
    addUserToGroups: users.addUserToGroups,
    removeUserFromGroup: users.removeUserFromGroup,
    listAccessKeys: accessKeys.listAccessKeys,
    createAccessKey: accessKeys.createAccessKey,
    updateAccessKeyStatus: accessKeys.updateAccessKeyStatus,
    deleteAccessKey: accessKeys.deleteAccessKey,
    deleteUser: users.deleteUser,
    listGroups: groups.listGroups,
    getGroup: groups.getGroup,
    createGroup: groups.createGroup,
    updateGroup: groups.updateGroup,
    addUsersToGroup: groups.addUsersToGroup,
    deleteGroup: groups.deleteGroup,
  };
}

export type IamService = ReturnType<typeof createIamService>;
