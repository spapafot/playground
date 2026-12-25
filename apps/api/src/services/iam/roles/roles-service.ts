import {
  AddRoleToInstanceProfileCommand,
  CreateInstanceProfileCommand,
  CreateRoleCommand,
  DeleteInstanceProfileCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  type IAMClient,
  type InstanceProfile,
  paginateListInstanceProfilesForRole,
  paginateListRoles,
  RemoveRoleFromInstanceProfileCommand,
  TagRoleCommand,
  UntagRoleCommand,
  UpdateAssumeRolePolicyCommand,
  UpdateRoleCommand,
  PutRolePolicyCommand,
  type Role,
} from '@aws-sdk/client-iam';
import { assertLoadedPolicy } from '../../shared/loaded-state.js';
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
import { readServicePrincipals } from '../../shared/service-role.js';
import type { PermissionsService } from '../permissions/permissions-service.js';
import { expectEntity, hasTags } from '../iam-common.js';
import {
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

const EC2_SERVICE_PRINCIPAL = 'ec2.amazonaws.com';
const HTTP_CONFLICT = 409;

/** The inline policy name the console uses to revoke a role's sessions. */
export const REVOKE_SESSIONS_POLICY_NAME = 'AWSRevokeOlderSessions';

/** A profile with another name was not made with the role, so its instances may still need it. */
function roleInOtherProfiles(roleName: string, profileNames: string[]): Error {
  const [subject, pronoun] =
    profileNames.length === 1 ? ['instance profile', 'it'] : ['instance profiles', 'them'];
  return Object.assign(
    new Error(
      `The role ${roleName} is in the ${subject} ${profileNames.join(', ')}. Remove the role from ${pronoun} with the AWS CLI or an SDK first. Nothing was deleted.`,
    ),
    { name: 'DeleteConflict', $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}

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

/** Reads the policy as the form sends it; IAM's own answers are URL-encoded. */
function trustsEc2(trustPolicy: string): boolean {
  return readServicePrincipals(encodeURIComponent(trustPolicy)).includes(EC2_SERVICE_PRINCIPAL);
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

  async function describeRole(roleName: string): Promise<Role> {
    const response = await getClient().send(new GetRoleCommand({ RoleName: roleName }));
    return expectEntity(response.Role, 'Role');
  }

  function listInstanceProfiles(roleName: string): Promise<InstanceProfile[]> {
    return collect(
      paginateListInstanceProfilesForRole({ client: getClient() }, { RoleName: roleName }),
      (page) => page.InstanceProfiles,
    );
  }

  async function getRole(roleName: string): Promise<RoleDetail> {
    const [role, instanceProfiles] = await Promise.all([
      describeRole(roleName),
      listInstanceProfiles(roleName),
    ]);
    return toRoleDetail(role, instanceProfiles);
  }

  /**
   * An instance takes a role only through an instance profile, so the console makes one with the
   * name of the role. A profile that cannot take the role is deleted again.
   */
  async function createInstanceProfile(
    roleName: string,
    path: string | undefined,
  ): Promise<InstanceProfile> {
    const response = await getClient().send(
      new CreateInstanceProfileCommand({ InstanceProfileName: roleName, Path: path }),
    );
    try {
      await getClient().send(
        new AddRoleToInstanceProfileCommand({ InstanceProfileName: roleName, RoleName: roleName }),
      );
    } catch (error) {
      await getClient()
        .send(new DeleteInstanceProfileCommand({ InstanceProfileName: roleName }))
        .catch(() => undefined);
      throw error;
    }
    return expectEntity(response.InstanceProfile, 'Instance profile');
  }

  /**
   * Creates the role, then attaches and embeds its policies and, for a role EC2 can assume, its
   * instance profile. If one of those fails the role is deleted again, so a failed create leaves
   * nothing behind.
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
    const instanceProfiles: InstanceProfile[] = [];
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
      if (trustsEc2(input.trustPolicy)) {
        instanceProfiles.push(await createInstanceProfile(input.roleName, input.path || undefined));
      }
    } catch (error) {
      await deleteRole(input.roleName).catch(() => undefined);
      throw error;
    }
    return toRoleDetail(expectEntity(response.Role, 'Role'), instanceProfiles);
  }

  /**
   * Changes what the user changed since `loaded`. UpdateRole sets a session duration that it is
   * not given back to one hour, so both settings always go out, one of them as it is now.
   */
  async function updateRole(
    roleName: string,
    edited: UpdateRoleInput,
    loaded: UpdateRoleInput = {},
  ): Promise<void> {
    const role = await describeRole(roleName);
    const isEdited = (field: keyof UpdateRoleInput) =>
      edited[field] !== undefined && edited[field] !== loaded[field];
    await getClient().send(
      new UpdateRoleCommand({
        RoleName: roleName,
        Description: isEdited('description') ? edited.description : role.Description,
        MaxSessionDuration: isEdited('maxSessionDuration')
          ? edited.maxSessionDuration
          : role.MaxSessionDuration,
      }),
    );
  }

  /** `loaded` is the policy that the document was made from. */
  async function updateTrustPolicy(
    roleName: string,
    document: string,
    loaded?: string,
  ): Promise<void> {
    if (loaded !== undefined) {
      const { trustPolicy } = toRoleDetail(await describeRole(roleName));
      assertLoadedPolicy(`The trust policy of ${roleName}`, loaded, trustPolicy);
    }
    await getClient().send(
      new UpdateAssumeRolePolicyCommand({ RoleName: roleName, PolicyDocument: document }),
    );
  }

  async function setRoleTags(roleName: string, change: TagsChange): Promise<void> {
    await saveTags(toRoleDetail(await describeRole(roleName)).tags, change, {
      remove: (keys) =>
        getClient().send(new UntagRoleCommand({ RoleName: roleName, TagKeys: keys })),
      set: (tags) =>
        getClient().send(new TagRoleCommand({ RoleName: roleName, Tags: toTagList(tags) })),
    });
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

  /**
   * Like the console: the instance profile with the role's own name is deleted with the role, and a
   * role in a profile with another name cannot be deleted. That is checked before anything changes.
   */
  async function deleteRole(roleName: string): Promise<void> {
    const profileNames = (await listInstanceProfiles(roleName)).map(
      (instanceProfile) => instanceProfile.InstanceProfileName ?? '',
    );
    const otherProfileNames = profileNames.filter((profileName) => profileName !== roleName);
    if (otherProfileNames.length > 0) throw roleInOtherProfiles(roleName, otherProfileNames);

    await removeAllPolicies('role', roleName);
    if (profileNames.includes(roleName)) {
      await getClient().send(
        new RemoveRoleFromInstanceProfileCommand({
          RoleName: roleName,
          InstanceProfileName: roleName,
        }),
      );
      await getClient().send(new DeleteInstanceProfileCommand({ InstanceProfileName: roleName }));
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
