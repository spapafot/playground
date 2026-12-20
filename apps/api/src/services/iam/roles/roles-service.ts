import {
  CreateRoleCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  type IAMClient,
  paginateListInstanceProfilesForRole,
  paginateListRoles,
  RemoveRoleFromInstanceProfileCommand,
  TagRoleCommand,
  UntagRoleCommand,
  UpdateAssumeRolePolicyCommand,
  UpdateRoleCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import type { PermissionsService } from '../permissions/permissions-service.js';
import { expectEntity, hasTags } from '../iam-common.js';
import {
  diffTags,
  type RoleDetail,
  type RoleSummary,
  toRoleDetail,
  toRoleSummary,
  toTagList,
} from '../iam-mappers.js';
import { collect } from '../principal-policies.js';

export interface CreateRoleInput {
  roleName: string;
  trustPolicy: string;
  description?: string;
  path?: string;
  maxSessionDuration?: number;
  tags?: Record<string, string>;
  policyArns?: string[];
  permissionsBoundaryArn?: string;
  /** A policy embedded in the role, as Create role step 2 "Create inline policy" makes. */
  inlinePolicy?: { policyName: string; document: string };
}

/** The inline policy name the console uses to revoke a role's sessions. */
export const REVOKE_SESSIONS_POLICY_NAME = 'AWSRevokeOlderSessions';

export function revokeSessionsPolicy(issuedBefore: Date) {
  return {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Deny',
        Action: ['*'],
        Resource: ['*'],
        Condition: { DateLessThan: { 'aws:TokenIssueTime': issuedBefore.toISOString() } },
      },
    ],
  };
}

export interface UpdateRoleInput {
  description?: string;
  maxSessionDuration?: number;
}

type RolesDependencies = Pick<PermissionsService, 'attachPolicies' | 'removeAllPolicies'>;

export function createRolesService(getClient: () => IAMClient, dependencies: RolesDependencies) {
  const { attachPolicies, removeAllPolicies } = dependencies;

  async function listRoles(): Promise<RoleSummary[]> {
    const roles = await collect(
      paginateListRoles({ client: getClient() }, {}),
      (page) => page.Roles,
    );
    return roles.map(toRoleSummary);
  }

  async function countRoles(): Promise<number> {
    return (await listRoles()).length;
  }

  async function getRole(roleName: string): Promise<RoleDetail> {
    const response = await getClient().send(new GetRoleCommand({ RoleName: roleName }));
    return toRoleDetail(expectEntity(response.Role, 'Role'));
  }

  /**
   * Creates the role, then attaches and embeds its policies. If one of those fails the role is
   * deleted again, so a failed create leaves nothing behind.
   */
  async function createRole(input: CreateRoleInput): Promise<RoleDetail> {
    const response = await getClient().send(
      new CreateRoleCommand({
        RoleName: input.roleName,
        AssumeRolePolicyDocument: input.trustPolicy,
        Description: input.description || undefined,
        Path: input.path || undefined,
        MaxSessionDuration: input.maxSessionDuration,
        PermissionsBoundary: input.permissionsBoundaryArn,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    try {
      await attachPolicies('role', input.roleName, input.policyArns ?? []);
      if (input.inlinePolicy) {
        await getClient().send(
          new PutRolePolicyCommand({
            RoleName: input.roleName,
            PolicyName: input.inlinePolicy.policyName,
            PolicyDocument: input.inlinePolicy.document,
          }),
        );
      }
    } catch (error) {
      await deleteRole(input.roleName).catch(() => undefined);
      throw error;
    }
    return toRoleDetail(expectEntity(response.Role, 'Role'));
  }

  async function updateRole(roleName: string, input: UpdateRoleInput): Promise<void> {
    await getClient().send(
      new UpdateRoleCommand({
        RoleName: roleName,
        Description: input.description,
        MaxSessionDuration: input.maxSessionDuration,
      }),
    );
  }

  async function updateTrustPolicy(roleName: string, document: string): Promise<void> {
    await getClient().send(
      new UpdateAssumeRolePolicyCommand({ RoleName: roleName, PolicyDocument: document }),
    );
  }

  async function setRoleTags(roleName: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags((await getRole(roleName)).tags, tags);
    if (removedKeys.length > 0) {
      await getClient().send(new UntagRoleCommand({ RoleName: roleName, TagKeys: removedKeys }));
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagRoleCommand({ RoleName: roleName, Tags: toTagList(changedTags) }),
      );
    }
  }

  /**
   * The console's "Revoke active sessions": an inline policy that denies everything to sessions
   * issued before now. Doing it again moves the cut-off to the new time.
   */
  async function revokeSessions(roleName: string, now = new Date()): Promise<void> {
    await getClient().send(
      new PutRolePolicyCommand({
        RoleName: roleName,
        PolicyName: REVOKE_SESSIONS_POLICY_NAME,
        PolicyDocument: JSON.stringify(revokeSessionsPolicy(now)),
      }),
    );
  }

  /** Like the console: the role's policies and instance profiles go with it. */
  async function deleteRole(roleName: string): Promise<void> {
    await removeAllPolicies('role', roleName);
    const instanceProfiles = await collect(
      paginateListInstanceProfilesForRole({ client: getClient() }, { RoleName: roleName }),
      (page) => page.InstanceProfiles,
    );
    for (const instanceProfile of instanceProfiles) {
      await getClient().send(
        new RemoveRoleFromInstanceProfileCommand({
          RoleName: roleName,
          InstanceProfileName: instanceProfile.InstanceProfileName,
        }),
      );
    }
    await getClient().send(new DeleteRoleCommand({ RoleName: roleName }));
  }

  return {
    listRoles,
    countRoles,
    getRole,
    createRole,
    updateRole,
    updateTrustPolicy,
    setRoleTags,
    revokeSessions,
    deleteRole,
  };
}

export type RolesService = ReturnType<typeof createRolesService>;
