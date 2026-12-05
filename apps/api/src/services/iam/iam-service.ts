import {
  AddUserToGroupCommand,
  CreateAccessKeyCommand,
  CreateGroupCommand,
  CreatePolicyCommand,
  CreatePolicyVersionCommand,
  CreateRoleCommand,
  CreateUserCommand,
  DeleteAccessKeyCommand,
  DeleteGroupCommand,
  DeletePolicyCommand,
  DeletePolicyVersionCommand,
  DeleteRoleCommand,
  DeleteUserCommand,
  GetAccessKeyLastUsedCommand,
  GetAccountSummaryCommand,
  GetGroupCommand,
  GetPolicyCommand,
  GetPolicyVersionCommand,
  GetRoleCommand,
  GetUserCommand,
  type Group,
  type IAMClient,
  type Policy,
  RemoveRoleFromInstanceProfileCommand,
  RemoveUserFromGroupCommand,
  SetDefaultPolicyVersionCommand,
  TagPolicyCommand,
  TagRoleCommand,
  TagUserCommand,
  UntagPolicyCommand,
  UntagRoleCommand,
  UntagUserCommand,
  UpdateAccessKeyCommand,
  UpdateAssumeRolePolicyCommand,
  UpdateRoleCommand,
  type User,
  paginateGetGroup,
  paginateListAccessKeys,
  paginateListEntitiesForPolicy,
  paginateListGroups,
  paginateListGroupsForUser,
  paginateListInstanceProfilesForRole,
  paginateListPolicies,
  paginateListPolicyVersions,
  paginateListRoles,
  paginateListUsers,
} from '@aws-sdk/client-iam';
import {
  type AccessKeyDetail,
  type AccessKeyStatus,
  type AccessKeySummary,
  type AccountSummary,
  type AttachedPolicy,
  type CreatedAccessKey,
  diffTags,
  type GroupSummary,
  type PolicyDetail,
  type PolicyEntity,
  type PolicySummary,
  type PolicyVersionDetail,
  type PolicyVersionSummary,
  type PrincipalKind,
  type RoleDetail,
  type RoleSummary,
  toAccessKeySummary,
  toAccountSummary,
  toAttachedInlinePolicy,
  toAttachedManagedPolicy,
  toGroupSummary,
  toPolicySummary,
  toPolicyVersionDetail,
  toPolicyVersionSummary,
  toRoleDetail,
  toRoleSummary,
  toTagList,
  toTagMap,
  toUserSummary,
  type UserDetail,
  type UserSummary,
  decodePolicyDocument,
} from './iam-mappers.js';
import { collect, createPrincipalPolicies } from './principal-policies.js';

const PROTECTED_CREDENTIALS_ERROR = 'ProtectedCredentialsException';
const HTTP_CONFLICT = 409;

export interface CreateRoleInput {
  roleName: string;
  trustPolicy: string;
  description?: string;
  path?: string;
  maxSessionDuration?: number;
  tags?: Record<string, string>;
  policyArns?: string[];
}

export interface UpdateRoleInput {
  description?: string;
  maxSessionDuration?: number;
}

export interface CreatePolicyInput {
  policyName: string;
  document: string;
  description?: string;
  path?: string;
  tags?: Record<string, string>;
}

export interface CreateUserInput {
  userName: string;
  path?: string;
  tags?: Record<string, string>;
  groupNames?: string[];
  policyArns?: string[];
}

export interface CreateGroupInput {
  groupName: string;
  path?: string;
  userNames?: string[];
  policyArns?: string[];
}

export interface InlinePolicy {
  policyName: string;
  document: string;
}

/**
 * The API reaches the emulator with one IAM access key. Deleting or deactivating it would cut
 * Playground off until the emulator restarts, so those requests are refused.
 */
function protectedCredentialsError(accessKeyId: string): Error {
  return Object.assign(
    new Error(
      `Playground uses the access key ${accessKeyId} to reach the emulator, so it cannot be ` +
        'deleted or deactivated here.',
    ),
    { name: PROTECTED_CREDENTIALS_ERROR, $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}

function hasTags(tags: Record<string, string> | undefined): tags is Record<string, string> {
  return tags !== undefined && Object.keys(tags).length > 0;
}

/** IAM always answers with the entity; a missing one means the emulator broke its contract. */
function expectEntity<Entity>(entity: Entity | undefined, entityName: string): Entity {
  if (entity === undefined) throw new Error(`The emulator answered without a ${entityName}.`);
  return entity;
}

export function createIamService(getClient: () => IAMClient) {
  const principalPolicies = createPrincipalPolicies(getClient);

  async function callerAccessKeyId(): Promise<string> {
    const credentials = await getClient().config.credentials();
    return credentials.accessKeyId;
  }

  // Account summary

  async function getAccountSummary(): Promise<AccountSummary> {
    const response = await getClient().send(new GetAccountSummaryCommand({}));
    return toAccountSummary(response.SummaryMap);
  }

  // Policies

  async function listSdkPolicies(): Promise<Policy[]> {
    return collect(paginateListPolicies({ client: getClient() }, {}), (page) => page.Policies);
  }

  async function getPoliciesByArn(): Promise<Map<string, PolicySummary>> {
    const policies = (await listSdkPolicies()).map(toPolicySummary);
    return new Map(policies.map((policy) => [policy.arn, policy]));
  }

  async function getSdkPolicy(policyArn: string): Promise<Policy> {
    const response = await getClient().send(new GetPolicyCommand({ PolicyArn: policyArn }));
    return response.Policy ?? {};
  }

  async function listPolicies(): Promise<PolicySummary[]> {
    const policies = (await listSdkPolicies()).map(toPolicySummary);
    // ListPolicies leaves descriptions out; only customer managed policies can have one here
    return Promise.all(
      policies.map(async (policy) =>
        policy.type === 'Customer managed'
          ? toPolicySummary(await getSdkPolicy(policy.arn))
          : policy,
      ),
    );
  }

  async function getPolicy(policyArn: string): Promise<PolicyDetail> {
    const policy = await getSdkPolicy(policyArn);
    const summary = toPolicySummary(policy);
    const version = await getClient().send(
      new GetPolicyVersionCommand({ PolicyArn: policyArn, VersionId: summary.defaultVersionId }),
    );
    return {
      ...summary,
      document: decodePolicyDocument(version.PolicyVersion?.Document),
      tags: toTagMap(policy.Tags),
    };
  }

  async function createPolicy(input: CreatePolicyInput): Promise<PolicySummary> {
    const response = await getClient().send(
      new CreatePolicyCommand({
        PolicyName: input.policyName,
        PolicyDocument: input.document,
        Description: input.description || undefined,
        Path: input.path || undefined,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    return toPolicySummary(response.Policy ?? {});
  }

  async function listPolicyEntities(policyArn: string): Promise<PolicyEntity[]> {
    const entities: PolicyEntity[] = [];
    const pages = paginateListEntitiesForPolicy({ client: getClient() }, { PolicyArn: policyArn });
    for await (const page of pages) {
      for (const role of page.PolicyRoles ?? []) {
        entities.push({ name: role.RoleName ?? '', id: role.RoleId ?? '', type: 'Role' });
      }
      for (const user of page.PolicyUsers ?? []) {
        entities.push({ name: user.UserName ?? '', id: user.UserId ?? '', type: 'User' });
      }
      for (const group of page.PolicyGroups ?? []) {
        entities.push({ name: group.GroupName ?? '', id: group.GroupId ?? '', type: 'Group' });
      }
    }
    return entities;
  }

  async function listPolicyVersions(policyArn: string): Promise<PolicyVersionSummary[]> {
    const versions = await collect(
      paginateListPolicyVersions({ client: getClient() }, { PolicyArn: policyArn }),
      (page) => page.Versions,
    );
    return versions.map(toPolicyVersionSummary);
  }

  async function getPolicyVersion(
    policyArn: string,
    versionId: string,
  ): Promise<PolicyVersionDetail> {
    const response = await getClient().send(
      new GetPolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }),
    );
    return toPolicyVersionDetail(response.PolicyVersion ?? {});
  }

  async function createPolicyVersion(
    policyArn: string,
    document: string,
    setAsDefault: boolean,
  ): Promise<PolicyVersionSummary> {
    const response = await getClient().send(
      new CreatePolicyVersionCommand({
        PolicyArn: policyArn,
        PolicyDocument: document,
        SetAsDefault: setAsDefault,
      }),
    );
    return toPolicyVersionSummary(response.PolicyVersion ?? {});
  }

  async function setDefaultPolicyVersion(policyArn: string, versionId: string): Promise<void> {
    await getClient().send(
      new SetDefaultPolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }),
    );
  }

  async function deletePolicyVersion(policyArn: string, versionId: string): Promise<void> {
    await getClient().send(
      new DeletePolicyVersionCommand({ PolicyArn: policyArn, VersionId: versionId }),
    );
  }

  async function setPolicyTags(policyArn: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags(
      toTagMap((await getSdkPolicy(policyArn)).Tags),
      tags,
    );
    if (removedKeys.length > 0) {
      await getClient().send(
        new UntagPolicyCommand({ PolicyArn: policyArn, TagKeys: removedKeys }),
      );
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagPolicyCommand({ PolicyArn: policyArn, Tags: toTagList(changedTags) }),
      );
    }
  }

  /** Like the console: detaches the policy everywhere and removes its other versions first. */
  async function deletePolicy(policyArn: string): Promise<void> {
    for (const entity of await listPolicyEntities(policyArn)) {
      const kind = entity.type.toLowerCase() as PrincipalKind;
      await principalPolicies[kind].detach(entity.name, policyArn);
    }
    for (const version of await listPolicyVersions(policyArn)) {
      if (!version.isDefaultVersion) await deletePolicyVersion(policyArn, version.versionId);
    }
    await getClient().send(new DeletePolicyCommand({ PolicyArn: policyArn }));
  }

  // Policies of roles, users and groups

  async function listPoliciesOf(
    kind: PrincipalKind,
    principalName: string,
    policiesByArn: ReadonlyMap<string, PolicySummary>,
    viaGroupName: string | null = null,
  ): Promise<AttachedPolicy[]> {
    const operations = principalPolicies[kind];
    const [attached, inlineNames] = await Promise.all([
      operations.listAttached(principalName),
      operations.listInline(principalName),
    ]);
    return [
      ...attached.map((policy) => toAttachedManagedPolicy(policy, policiesByArn, viaGroupName)),
      ...inlineNames.map((policyName) => toAttachedInlinePolicy(policyName, viaGroupName)),
    ];
  }

  /** Managed and inline policies of a role or group; the policy list adds attachment counts. */
  async function listPrincipalPolicies(
    kind: PrincipalKind,
    principalName: string,
  ): Promise<AttachedPolicy[]> {
    return listPoliciesOf(kind, principalName, await getPoliciesByArn());
  }

  async function attachPolicies(
    kind: PrincipalKind,
    principalName: string,
    policyArns: string[],
  ): Promise<void> {
    for (const policyArn of policyArns) {
      await principalPolicies[kind].attach(principalName, policyArn);
    }
  }

  async function detachPolicy(
    kind: PrincipalKind,
    principalName: string,
    policyArn: string,
  ): Promise<void> {
    await principalPolicies[kind].detach(principalName, policyArn);
  }

  async function getInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
  ): Promise<InlinePolicy> {
    return {
      policyName,
      document: await principalPolicies[kind].getInline(principalName, policyName),
    };
  }

  async function putInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
    document: string,
  ): Promise<void> {
    await principalPolicies[kind].putInline(principalName, policyName, document);
  }

  async function deleteInlinePolicy(
    kind: PrincipalKind,
    principalName: string,
    policyName: string,
  ): Promise<void> {
    await principalPolicies[kind].deleteInline(principalName, policyName);
  }

  /** Removes every managed and inline policy, as the console does before a delete. */
  async function removeAllPolicies(kind: PrincipalKind, principalName: string): Promise<void> {
    const operations = principalPolicies[kind];
    for (const policy of await operations.listAttached(principalName)) {
      await operations.detach(principalName, policy.policyArn);
    }
    for (const policyName of await operations.listInline(principalName)) {
      await operations.deleteInline(principalName, policyName);
    }
  }

  // Roles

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

  async function createRole(input: CreateRoleInput): Promise<RoleDetail> {
    const response = await getClient().send(
      new CreateRoleCommand({
        RoleName: input.roleName,
        AssumeRolePolicyDocument: input.trustPolicy,
        Description: input.description || undefined,
        Path: input.path || undefined,
        MaxSessionDuration: input.maxSessionDuration,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    await attachPolicies('role', input.roleName, input.policyArns ?? []);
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

  // Users

  async function listUserGroupNames(userName: string): Promise<string[]> {
    const groups = await collect(
      paginateListGroupsForUser({ client: getClient() }, { UserName: userName }),
      (page) => page.Groups,
    );
    return groups.map((group) => group.GroupName ?? '');
  }

  async function listAccessKeySummaries(userName: string): Promise<AccessKeySummary[]> {
    const keys = await collect(
      paginateListAccessKeys({ client: getClient() }, { UserName: userName }),
      (page) => page.AccessKeyMetadata,
    );
    return keys.map(toAccessKeySummary);
  }

  async function summarizeUser(user: User): Promise<UserSummary> {
    const userName = user.UserName ?? '';
    const [groupNames, accessKeys] = await Promise.all([
      listUserGroupNames(userName),
      listAccessKeySummaries(userName),
    ]);
    return toUserSummary(user, groupNames, accessKeys);
  }

  async function listUsers(): Promise<UserSummary[]> {
    const users = await collect(
      paginateListUsers({ client: getClient() }, {}),
      (page) => page.Users,
    );
    return Promise.all(users.map(summarizeUser));
  }

  async function getSdkUser(userName: string): Promise<User> {
    const response = await getClient().send(new GetUserCommand({ UserName: userName }));
    return expectEntity(response.User, 'User');
  }

  async function getUser(userName: string): Promise<UserDetail> {
    const user = await getSdkUser(userName);
    return { ...(await summarizeUser(user)), tags: toTagMap(user.Tags) };
  }

  async function addUserToGroups(userName: string, groupNames: string[]): Promise<void> {
    for (const groupName of groupNames) {
      await getClient().send(
        new AddUserToGroupCommand({ GroupName: groupName, UserName: userName }),
      );
    }
  }

  async function removeUserFromGroup(userName: string, groupName: string): Promise<void> {
    await getClient().send(
      new RemoveUserFromGroupCommand({ GroupName: groupName, UserName: userName }),
    );
  }

  async function createUser(input: CreateUserInput): Promise<UserSummary> {
    const response = await getClient().send(
      new CreateUserCommand({
        UserName: input.userName,
        Path: input.path || undefined,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    await addUserToGroups(input.userName, input.groupNames ?? []);
    await attachPolicies('user', input.userName, input.policyArns ?? []);
    return toUserSummary(expectEntity(response.User, 'User'), input.groupNames ?? [], []);
  }

  async function setUserTags(userName: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags(
      toTagMap((await getSdkUser(userName)).Tags),
      tags,
    );
    if (removedKeys.length > 0) {
      await getClient().send(new UntagUserCommand({ UserName: userName, TagKeys: removedKeys }));
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagUserCommand({ UserName: userName, Tags: toTagList(changedTags) }),
      );
    }
  }

  /** Direct, group and inline policies, as on the console's user Permissions tab. */
  async function listUserPolicies(userName: string): Promise<AttachedPolicy[]> {
    const [policiesByArn, groupNames] = await Promise.all([
      getPoliciesByArn(),
      listUserGroupNames(userName),
    ]);
    const policyLists = await Promise.all([
      listPoliciesOf('user', userName, policiesByArn),
      ...groupNames.map((groupName) =>
        listPoliciesOf('group', groupName, policiesByArn, groupName),
      ),
    ]);
    return policyLists.flat();
  }

  async function listAccessKeys(userName: string): Promise<AccessKeyDetail[]> {
    const [keys, user] = await Promise.all([
      listAccessKeySummaries(userName),
      getSdkUser(userName),
    ]);
    const tags = toTagMap(user.Tags);
    return Promise.all(
      keys.map(async (key) => {
        const response = await getClient().send(
          new GetAccessKeyLastUsedCommand({ AccessKeyId: key.accessKeyId }),
        );
        const lastUsed = response.AccessKeyLastUsed;
        return {
          ...key,
          description: tags[key.accessKeyId] || null,
          lastUsedDate: lastUsed?.LastUsedDate?.toISOString() ?? null,
          lastUsedRegion: lastUsed?.Region ?? null,
          lastUsedService: lastUsed?.ServiceName ?? null,
        };
      }),
    );
  }

  async function createAccessKey(
    userName: string,
    description: string | undefined,
  ): Promise<CreatedAccessKey> {
    const response = await getClient().send(new CreateAccessKeyCommand({ UserName: userName }));
    const accessKey = response.AccessKey;
    const accessKeyId = accessKey?.AccessKeyId ?? '';
    if (description) {
      await getClient().send(
        new TagUserCommand({
          UserName: userName,
          Tags: [{ Key: accessKeyId, Value: description }],
        }),
      );
    }
    return {
      accessKeyId,
      status: accessKey?.Status === 'Inactive' ? 'Inactive' : 'Active',
      createDate: accessKey?.CreateDate?.toISOString() ?? null,
      userName,
      secretAccessKey: accessKey?.SecretAccessKey ?? '',
    };
  }

  async function guardAccessKey(accessKeyId: string): Promise<void> {
    if (accessKeyId === (await callerAccessKeyId())) throw protectedCredentialsError(accessKeyId);
  }

  async function updateAccessKeyStatus(
    userName: string,
    accessKeyId: string,
    status: AccessKeyStatus,
  ): Promise<void> {
    if (status === 'Inactive') await guardAccessKey(accessKeyId);
    await getClient().send(
      new UpdateAccessKeyCommand({ UserName: userName, AccessKeyId: accessKeyId, Status: status }),
    );
  }

  async function deleteAccessKey(userName: string, accessKeyId: string): Promise<void> {
    await guardAccessKey(accessKeyId);
    const tags = toTagMap((await getSdkUser(userName)).Tags);
    await getClient().send(
      new DeleteAccessKeyCommand({ UserName: userName, AccessKeyId: accessKeyId }),
    );
    if (accessKeyId in tags) {
      await getClient().send(new UntagUserCommand({ UserName: userName, TagKeys: [accessKeyId] }));
    }
  }

  /** Like the console: keys, group memberships and policies are removed before the user. */
  async function deleteUser(userName: string): Promise<void> {
    const accessKeys = await listAccessKeySummaries(userName);
    const callerKeyId = await callerAccessKeyId();
    const callerKey = accessKeys.find((key) => key.accessKeyId === callerKeyId);
    if (callerKey) throw protectedCredentialsError(callerKey.accessKeyId);

    for (const key of accessKeys) {
      await getClient().send(
        new DeleteAccessKeyCommand({ UserName: userName, AccessKeyId: key.accessKeyId }),
      );
    }
    for (const groupName of await listUserGroupNames(userName)) {
      await removeUserFromGroup(userName, groupName);
    }
    await removeAllPolicies('user', userName);
    await getClient().send(new DeleteUserCommand({ UserName: userName }));
  }

  // Groups

  async function summarizeGroup(group: Group): Promise<GroupSummary> {
    const groupName = group.GroupName ?? '';
    const operations = principalPolicies.group;
    const [members, attachedPolicies, inlinePolicyNames] = await Promise.all([
      collect(
        paginateGetGroup({ client: getClient() }, { GroupName: groupName }),
        (page) => page.Users,
      ),
      operations.listAttached(groupName),
      operations.listInline(groupName),
    ]);
    const userNames = members.map((user) => user.UserName ?? '');
    return toGroupSummary(group, userNames, attachedPolicies, inlinePolicyNames);
  }

  async function listGroups(): Promise<GroupSummary[]> {
    const groups = await collect(
      paginateListGroups({ client: getClient() }, {}),
      (page) => page.Groups,
    );
    return Promise.all(groups.map(summarizeGroup));
  }

  async function getGroup(groupName: string): Promise<GroupSummary> {
    const response = await getClient().send(new GetGroupCommand({ GroupName: groupName }));
    return summarizeGroup(expectEntity(response.Group, 'Group'));
  }

  async function addUsersToGroup(groupName: string, userNames: string[]): Promise<void> {
    for (const userName of userNames) {
      await getClient().send(
        new AddUserToGroupCommand({ GroupName: groupName, UserName: userName }),
      );
    }
  }

  async function createGroup(input: CreateGroupInput): Promise<GroupSummary> {
    const response = await getClient().send(
      new CreateGroupCommand({ GroupName: input.groupName, Path: input.path || undefined }),
    );
    await addUsersToGroup(input.groupName, input.userNames ?? []);
    await attachPolicies('group', input.groupName, input.policyArns ?? []);
    return toGroupSummary(expectEntity(response.Group, 'Group'), input.userNames ?? [], [], []);
  }

  /** Like the console: members are removed and policies detached before the group. */
  async function deleteGroup(groupName: string): Promise<void> {
    const group = await getGroup(groupName);
    for (const userName of group.userNames) {
      await removeUserFromGroup(userName, groupName);
    }
    await removeAllPolicies('group', groupName);
    await getClient().send(new DeleteGroupCommand({ GroupName: groupName }));
  }

  return {
    getAccountSummary,
    listPolicies,
    getPolicy,
    createPolicy,
    deletePolicy,
    listPolicyEntities,
    listPolicyVersions,
    getPolicyVersion,
    createPolicyVersion,
    setDefaultPolicyVersion,
    deletePolicyVersion,
    setPolicyTags,
    listPrincipalPolicies,
    attachPolicies,
    detachPolicy,
    getInlinePolicy,
    putInlinePolicy,
    deleteInlinePolicy,
    listRoles,
    countRoles,
    getRole,
    createRole,
    updateRole,
    updateTrustPolicy,
    setRoleTags,
    deleteRole,
    listUsers,
    getUser,
    createUser,
    setUserTags,
    listUserPolicies,
    addUserToGroups,
    removeUserFromGroup,
    listAccessKeys,
    createAccessKey,
    updateAccessKeyStatus,
    deleteAccessKey,
    deleteUser,
    listGroups,
    getGroup,
    createGroup,
    addUsersToGroup,
    deleteGroup,
  };
}

export type IamService = ReturnType<typeof createIamService>;
