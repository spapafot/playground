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
import { saveTags, type TagsChange } from '../../shared/save-tags.js';
import { withRollback } from '../../shared/with-rollback.js';
import type { AccessKeysService } from '../access-keys/access-keys-service.js';
import type { PermissionsService } from '../permissions/permissions-service.js';
import type { PoliciesService } from '../policies/policies-service.js';
import { protectedCredentialsError } from '../access-keys/access-keys-service.js';
import { expectEntity, getSdkUser, hasTags } from '../iam-common.js';
import {
  type AttachedPolicy,
  NO_USER_CREDENTIALS,
  toTagList,
  toTagMap,
  toUserSummary,
  type UserDetail,
  type UserSummary,
} from '../iam-mappers.js';
import { collect } from '../principal-policies.js';
import {
  type ConsoleAccessInput,
  setConsoleAccess,
} from '../user-credentials/console-access-service.js';
import {
  removeUserCredentials,
  summarizeUserCredentials,
} from '../user-credentials/user-credentials-service.js';

export interface CreateUserInput {
  userName: string;
  path?: string;
  tags?: Record<string, string>;
  groupNames?: string[];
  policyArns?: string[];
  permissionsBoundaryArn?: string;
  /** Gives the user a console password. */
  consoleAccess?: ConsoleAccessInput;
  /** Copies the group memberships, managed and inline policies of this existing user. */
  copyPermissionsFrom?: string;
}

export interface CreateUserResult {
  user: UserSummary;
  /** The console password, which IAM never shows again; null without console access. */
  consolePassword: string | null;
}

type UsersDependencies = Pick<AccessKeysService, 'callerAccessKeyId' | 'listAccessKeySummaries'> &
  Pick<
    PermissionsService,
    | 'listPoliciesOf'
    | 'attachPolicies'
    | 'removeAllPolicies'
    | 'getInlinePolicy'
    | 'putInlinePolicy'
  > &
  Pick<PoliciesService, 'getPoliciesByArn'>;

export function createUsersService(getClient: () => IAMClient, dependencies: UsersDependencies) {
  const {
    attachPolicies,
    callerAccessKeyId,
    getInlinePolicy,
    getPoliciesByArn,
    listAccessKeySummaries,
    listPoliciesOf,
    putInlinePolicy,
    removeAllPolicies,
  } = dependencies;
  const clients = { iam: getClient };

  async function listUserGroupNames(userName: string): Promise<string[]> {
    const groups = await collect(
      paginateListGroupsForUser({ client: getClient() }, { UserName: userName }),
      (page) => page.Groups,
    );
    return groups.map((group) => group.GroupName ?? '');
  }

  async function summarizeUser(user: User): Promise<UserSummary> {
    const userName = user.UserName ?? '';
    const [groupNames, accessKeys, credentials] = await Promise.all([
      listUserGroupNames(userName),
      listAccessKeySummaries(userName),
      summarizeUserCredentials(clients, userName),
    ]);
    return toUserSummary(user, groupNames, accessKeys, credentials);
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

  /** All or none: the user leaves the new groups again when a later one is refused. */
  async function addUserToGroups(userName: string, groupNames: string[]): Promise<void> {
    if (groupNames.length === 0) return;
    const currentGroupNames = await listUserGroupNames(userName);
    await withRollback(async (onFailure) => {
      for (const groupName of groupNames.filter((name) => !currentGroupNames.includes(name))) {
        await getClient().send(
          new AddUserToGroupCommand({ GroupName: groupName, UserName: userName }),
        );
        onFailure(() => removeUserFromGroup(userName, groupName));
      }
    });
  }

  async function removeUserFromGroup(userName: string, groupName: string): Promise<void> {
    await getClient().send(
      new RemoveUserFromGroupCommand({ GroupName: groupName, UserName: userName }),
    );
  }

  /** "Copy permissions": the source user's groups and its own managed and inline policies. */
  async function copyPermissions(sourceUserName: string, userName: string): Promise<void> {
    // Not inside Promise.all: awaiting there left a missing user's group lookup unhandled
    const policiesByArn = await getPoliciesByArn();
    const [groupNames, policies] = await Promise.all([
      listUserGroupNames(sourceUserName),
      listPoliciesOf('user', sourceUserName, policiesByArn),
    ]);
    await addUserToGroups(userName, groupNames);
    const managedPolicyArns = policies.flatMap((policy) =>
      policy.policyArn === null ? [] : [policy.policyArn],
    );
    await attachPolicies('user', userName, managedPolicyArns);
    for (const policy of policies.filter((candidate) => candidate.policyArn === null)) {
      const { document } = await getInlinePolicy('user', sourceUserName, policy.policyName);
      await putInlinePolicy('user', userName, policy.policyName, document);
    }
  }

  /**
   * Creates the user, then its groups, policies and console password. If one of those fails the
   * user is deleted again, so a failed create leaves nothing behind.
   */
  async function createUser(input: CreateUserInput): Promise<CreateUserResult> {
    const response = await getClient().send(
      new CreateUserCommand({
        UserName: input.userName,
        Path: input.path || undefined,
        PermissionsBoundary: input.permissionsBoundaryArn,
        Tags: hasTags(input.tags) ? toTagList(input.tags) : undefined,
      }),
    );
    let consolePassword: string | null = null;
    try {
      await addUserToGroups(input.userName, input.groupNames ?? []);
      await attachPolicies('user', input.userName, input.policyArns ?? []);
      if (input.copyPermissionsFrom) {
        await copyPermissions(input.copyPermissionsFrom, input.userName);
      }
      if (input.consoleAccess) {
        consolePassword = await setConsoleAccess(clients, input.userName, input.consoleAccess);
      }
    } catch (error) {
      await deleteUser(input.userName).catch(() => undefined);
      throw error;
    }
    const groupNames = await listUserGroupNames(input.userName);
    return {
      user: toUserSummary(expectEntity(response.User, 'User'), groupNames, [], {
        ...NO_USER_CREDENTIALS,
        consoleAccess: input.consoleAccess !== undefined,
      }),
      consolePassword,
    };
  }

  async function setUserTags(userName: string, change: TagsChange): Promise<void> {
    await saveTags(toTagMap((await getSdkUser(getClient(), userName)).Tags), change, {
      remove: (keys) =>
        getClient().send(new UntagUserCommand({ UserName: userName, TagKeys: keys })),
      set: (tags) =>
        getClient().send(new TagUserCommand({ UserName: userName, Tags: toTagList(tags) })),
    });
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

  /** Like the console: credentials, group memberships and policies are removed first. */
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
    await removeUserCredentials(clients, userName);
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
