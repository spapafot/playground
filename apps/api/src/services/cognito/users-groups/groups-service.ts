import {
  AdminAddUserToGroupCommand,
  AdminRemoveUserFromGroupCommand,
  type CognitoIdentityProviderClient,
  CreateGroupCommand,
  DeleteGroupCommand,
  GetGroupCommand,
  type GroupType,
  paginateAdminListGroupsForUser,
  paginateListGroups,
  paginateListUsersInGroup,
  UpdateGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { type CognitoUser, toUserDto } from './users-service.js';

/** ListGroups, ListUsersInGroup and AdminListGroupsForUser take at most 60 per page. */
const PAGE_SIZE = 60;

export interface CognitoGroup {
  groupName: string;
  description: string | null;
  roleArn: string | null;
  precedence: number | null;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface CreateGroupInput {
  groupName: string;
  description?: string;
  roleArn?: string;
  precedence?: number;
}

/**
 * The emulator keeps the role and the precedence when UpdateGroup leaves them out and refuses an
 * empty role, so neither can be removed once set; an empty description clears it.
 */
export interface UpdateGroupInput {
  description: string;
  roleArn?: string;
  precedence?: number;
}

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toGroupDto(group: GroupType): CognitoGroup {
  return {
    groupName: group.GroupName ?? '',
    description: group.Description || null,
    roleArn: group.RoleArn || null,
    precedence: group.Precedence ?? null,
    creationDate: isoDate(group.CreationDate),
    lastModifiedDate: isoDate(group.LastModifiedDate),
  };
}

function requireGroup(group: GroupType | undefined, groupName: string): CognitoGroup {
  if (!group) throw new Error(`Cognito returned no group for ${groupName}.`);
  return toGroupDto(group);
}

export async function listGroups(
  client: CognitoIdentityProviderClient,
  poolId: string,
): Promise<CognitoGroup[]> {
  const groups: CognitoGroup[] = [];
  const pages = paginateListGroups(
    { client, pageSize: PAGE_SIZE },
    { UserPoolId: poolId, Limit: PAGE_SIZE },
  );
  for await (const page of pages) groups.push(...(page.Groups ?? []).map(toGroupDto));
  return groups;
}

export async function getGroup(
  client: CognitoIdentityProviderClient,
  poolId: string,
  groupName: string,
): Promise<CognitoGroup> {
  const { Group } = await client.send(
    new GetGroupCommand({ UserPoolId: poolId, GroupName: groupName }),
  );
  return requireGroup(Group, groupName);
}

export async function createGroup(
  client: CognitoIdentityProviderClient,
  poolId: string,
  input: CreateGroupInput,
): Promise<CognitoGroup> {
  const { Group } = await client.send(
    new CreateGroupCommand({
      UserPoolId: poolId,
      GroupName: input.groupName,
      Description: input.description || undefined,
      RoleArn: input.roleArn || undefined,
      Precedence: input.precedence,
    }),
  );
  return requireGroup(Group, input.groupName);
}

export async function updateGroup(
  client: CognitoIdentityProviderClient,
  poolId: string,
  groupName: string,
  input: UpdateGroupInput,
): Promise<CognitoGroup> {
  const { Group } = await client.send(
    new UpdateGroupCommand({
      UserPoolId: poolId,
      GroupName: groupName,
      Description: input.description,
      RoleArn: input.roleArn || undefined,
      Precedence: input.precedence,
    }),
  );
  return requireGroup(Group, groupName);
}

export async function deleteGroup(
  client: CognitoIdentityProviderClient,
  poolId: string,
  groupName: string,
): Promise<void> {
  await client.send(new DeleteGroupCommand({ UserPoolId: poolId, GroupName: groupName }));
}

export async function listGroupMembers(
  client: CognitoIdentityProviderClient,
  poolId: string,
  groupName: string,
): Promise<CognitoUser[]> {
  const users: CognitoUser[] = [];
  const pages = paginateListUsersInGroup(
    { client, pageSize: PAGE_SIZE },
    { UserPoolId: poolId, GroupName: groupName, Limit: PAGE_SIZE },
  );
  for await (const page of pages) users.push(...(page.Users ?? []).map(toUserDto));
  return users;
}

export async function listGroupsForUser(
  client: CognitoIdentityProviderClient,
  poolId: string,
  userName: string,
): Promise<CognitoGroup[]> {
  const groups: CognitoGroup[] = [];
  const pages = paginateAdminListGroupsForUser(
    { client, pageSize: PAGE_SIZE },
    { UserPoolId: poolId, Username: userName, Limit: PAGE_SIZE },
  );
  for await (const page of pages) groups.push(...(page.Groups ?? []).map(toGroupDto));
  return groups;
}

export async function addUserToGroup(
  client: CognitoIdentityProviderClient,
  poolId: string,
  groupName: string,
  userName: string,
): Promise<void> {
  await client.send(
    new AdminAddUserToGroupCommand({
      UserPoolId: poolId,
      GroupName: groupName,
      Username: userName,
    }),
  );
}

export async function removeUserFromGroup(
  client: CognitoIdentityProviderClient,
  poolId: string,
  groupName: string,
  userName: string,
): Promise<void> {
  await client.send(
    new AdminRemoveUserFromGroupCommand({
      UserPoolId: poolId,
      GroupName: groupName,
      Username: userName,
    }),
  );
}
