import {
  AddUserToGroupCommand,
  CreateGroupCommand,
  DeleteGroupCommand,
  GetGroupCommand,
  type Group,
  type IAMClient,
  paginateGetGroup,
  paginateListGroups,
  UpdateGroupCommand,
} from '@aws-sdk/client-iam';
import type { PermissionsService } from '../permissions/permissions-service.js';
import type { UsersService } from '../users/users-service.js';
import { expectEntity } from '../iam-common.js';
import { type GroupSummary, toGroupSummary } from '../iam-mappers.js';
import { collect, createPrincipalPolicies } from '../principal-policies.js';

export interface CreateGroupInput {
  groupName: string;
  path?: string;
  userNames?: string[];
  policyArns?: string[];
}

export interface UpdateGroupInput {
  newGroupName?: string;
  newPath?: string;
}

type GroupsDependencies = Pick<PermissionsService, 'attachPolicies' | 'removeAllPolicies'> &
  Pick<UsersService, 'removeUserFromGroup'>;

export function createGroupsService(getClient: () => IAMClient, dependencies: GroupsDependencies) {
  const { attachPolicies, removeAllPolicies, removeUserFromGroup } = dependencies;
  const principalPolicies = createPrincipalPolicies(getClient);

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

  /** Renames the group or moves it to another path; members and policies stay with it. */
  async function updateGroup(groupName: string, input: UpdateGroupInput): Promise<void> {
    await getClient().send(
      new UpdateGroupCommand({
        GroupName: groupName,
        NewGroupName: input.newGroupName,
        NewPath: input.newPath,
      }),
    );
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
    summarizeGroup,
    listGroups,
    getGroup,
    addUsersToGroup,
    createGroup,
    updateGroup,
    deleteGroup,
  };
}

export type GroupsService = ReturnType<typeof createGroupsService>;
