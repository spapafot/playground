import { cognitoPaths } from '../cognito-paths';

const USERS_PATTERN = cognitoPaths.sectionPattern('users');
const GROUPS_PATTERN = cognitoPaths.sectionPattern('groups');

// Details pages sit under "details/", as in the console, so a user or group named "create"
// does not collide with the create pages.
const DETAILS_SEGMENT = 'details';

function usersPath(poolId: string): string {
  return cognitoPaths.section(poolId, 'users');
}

function groupsPath(poolId: string): string {
  return cognitoPaths.section(poolId, 'groups');
}

function userPath(poolId: string, userName: string): string {
  return `${usersPath(poolId)}/${DETAILS_SEGMENT}/${encodeURIComponent(userName)}`;
}

function groupPath(poolId: string, groupName: string): string {
  return `${groupsPath(poolId)}/${DETAILS_SEGMENT}/${encodeURIComponent(groupName)}`;
}

export const usersGroupsPaths = {
  users: usersPath,
  createUserPattern: `${USERS_PATTERN}/create`,
  createUser: (poolId: string) => `${usersPath(poolId)}/create`,
  createImportJobPattern: `${USERS_PATTERN}/create-import-job`,
  createImportJob: (poolId: string) => `${usersPath(poolId)}/create-import-job`,
  userPattern: `${USERS_PATTERN}/${DETAILS_SEGMENT}/:userName`,
  user: userPath,
  editUserAttributesPattern: `${USERS_PATTERN}/${DETAILS_SEGMENT}/:userName/edit-attributes`,
  editUserAttributes: (poolId: string, userName: string) =>
    `${userPath(poolId, userName)}/edit-attributes`,
  groups: groupsPath,
  createGroupPattern: `${GROUPS_PATTERN}/create`,
  createGroup: (poolId: string) => `${groupsPath(poolId)}/create`,
  groupPattern: `${GROUPS_PATTERN}/${DETAILS_SEGMENT}/:groupName`,
  group: groupPath,
  editGroupPattern: `${GROUPS_PATTERN}/${DETAILS_SEGMENT}/:groupName/edit`,
  editGroup: (poolId: string, groupName: string) => `${groupPath(poolId, groupName)}/edit`,
};
