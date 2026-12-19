import {
  AddUserToGroupCommand,
  CreateUserCommand,
  DeleteAccessKeyCommand,
  DeleteUserCommand,
  type IAMClient,
  paginateListGroupsForUser,
  paginateListUsers,
  RemoveUserFromGroupCommand,
  TagUserCommand,
  UntagUserCommand,
  type User,
} from '@aws-sdk/client-iam';
import type { AccessKeysService } from '../access-keys/access-keys-service.js';
import type { PermissionsService } from '../permissions/permissions-service.js';
import type { PoliciesService } from '../policies/policies-service.js';
import { protectedCredentialsError } from '../access-keys/access-keys-service.js';
import { expectEntity, getSdkUser, hasTags } from '../iam-common.js';
import {
  type AttachedPolicy,
  diffTags,
  toTagList,
  toTagMap,
  toUserSummary,
  type UserDetail,
  type UserSummary,
} from '../iam-mappers.js';
import { collect } from '../principal-policies.js';

export interface CreateUserInput {
  userName: string;
  path?: string;
  tags?: Record<string, string>;
  groupNames?: string[];
  policyArns?: string[];
  permissionsBoundaryArn?: string;
}

type UsersDependencies = Pick<AccessKeysService, 'callerAccessKeyId' | 'listAccessKeySummaries'> &
  Pick<PermissionsService, 'listPoliciesOf' | 'attachPolicies' | 'removeAllPolicies'> &
  Pick<PoliciesService, 'getPoliciesByArn'>;

export function createUsersService(getClient: () => IAMClient, dependencies: UsersDependencies) {
  const {
    attachPolicies,
    callerAccessKeyId,
    getPoliciesByArn,
    listAccessKeySummaries,
    listPoliciesOf,
    removeAllPolicies,
  } = dependencies;

  async function listUserGroupNames(userName: string): Promise<string[]> {
    const groups = await collect(
      paginateListGroupsForUser({ client: getClient() }, { UserName: userName }),
      (page) => page.Groups,
    );
    return groups.map((group) => group.GroupName ?? '');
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

  async function getUser(userName: string): Promise<UserDetail> {
    const user = await getSdkUser(getClient(), userName);
    return {
      ...(await summarizeUser(user)),
      tags: toTagMap(user.Tags),
      permissionsBoundaryArn: user.PermissionsBoundary?.PermissionsBoundaryArn ?? null,
    };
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
        PermissionsBoundary: input.permissionsBoundaryArn,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    await addUserToGroups(input.userName, input.groupNames ?? []);
    await attachPolicies('user', input.userName, input.policyArns ?? []);
    return toUserSummary(expectEntity(response.User, 'User'), input.groupNames ?? [], []);
  }

  async function setUserTags(userName: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags(
      toTagMap((await getSdkUser(getClient(), userName)).Tags),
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

  return {
    listUserGroupNames,
    summarizeUser,
    listUsers,
    getUser,
    addUserToGroups,
    removeUserFromGroup,
    createUser,
    setUserTags,
    listUserPolicies,
    deleteUser,
  };
}

export type UsersService = ReturnType<typeof createUsersService>;
