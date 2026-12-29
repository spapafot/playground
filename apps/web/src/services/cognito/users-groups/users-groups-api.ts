import { request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import type {
  CognitoGroup,
  CognitoUser,
  CreateGroupInput,
  CreateImportJobInput,
  CreateUserInput,
  IamRoleOption,
  UpdateGroupInput,
  UserAction,
  UserAttributeChanges,
  EventFeedback,
  UserAuthEventPage,
  UserDevice,
  UserSession,
  UserFilter,
  UserImportJob,
} from './users-groups-types';

function userApiPath(poolId: string, userName: string): string {
  return `${userPoolApiPath(poolId)}/users/${encodeURIComponent(userName)}`;
}

function deviceApiPath(poolId: string, userName: string, deviceKey: string): string {
  return `${userApiPath(poolId, userName)}/devices/${encodeURIComponent(deviceKey)}`;
}

function groupApiPath(poolId: string, groupName: string): string {
  return `${userPoolApiPath(poolId)}/groups/${encodeURIComponent(groupName)}`;
}

function memberApiPath(poolId: string, groupName: string, userName: string): string {
  return `${groupApiPath(poolId, groupName)}/members/${encodeURIComponent(userName)}`;
}

function importJobApiPath(poolId: string, jobId: string): string {
  return `${userPoolApiPath(poolId)}/import-jobs/${encodeURIComponent(jobId)}`;
}

/** A search with an empty value lists every user, so the query string is left out. */
export function usersQueryString(filter: UserFilter | undefined): string {
  if (!filter || filter.value.trim() === '') return '';
  const search = new URLSearchParams({ property: filter.property, value: filter.value.trim() });
  return `?${search.toString()}`;
}

interface RoleListItem {
  roleName: string;
  arn: string;
}

export const usersGroupsApi = {
  listUsers: async (poolId: string, filter?: UserFilter): Promise<CognitoUser[]> =>
    (
      await request<{ users: CognitoUser[] }>(
        `${userPoolApiPath(poolId)}/users${usersQueryString(filter)}`,
      )
    ).users,

  getUser: async (poolId: string, userName: string): Promise<CognitoUser> =>
    (await request<{ user: CognitoUser }>(userApiPath(poolId, userName))).user,

  createUser: async (poolId: string, input: CreateUserInput): Promise<CognitoUser> =>
    (
      await request<{ user: CognitoUser }>(`${userPoolApiPath(poolId)}/users`, {
        method: 'POST',
        body: input,
      })
    ).user,

  deleteUser: (poolId: string, userName: string): Promise<void> =>
    request<void>(userApiPath(poolId, userName), { method: 'DELETE' }),

  updateUserAttributes: (
    poolId: string,
    userName: string,
    changes: UserAttributeChanges,
  ): Promise<void> =>
    request<void>(`${userApiPath(poolId, userName)}/attributes`, { method: 'PUT', body: changes }),

  runUserAction: (poolId: string, userName: string, action: UserAction): Promise<void> =>
    request<void>(`${userApiPath(poolId, userName)}/${action}`, { method: 'POST' }),

  setUserPassword: (
    poolId: string,
    userName: string,
    input: { password: string; permanent: boolean },
  ): Promise<void> =>
    request<void>(`${userApiPath(poolId, userName)}/password`, { method: 'POST', body: input }),

  listUserGroups: async (poolId: string, userName: string): Promise<CognitoGroup[]> =>
    (await request<{ groups: CognitoGroup[] }>(`${userApiPath(poolId, userName)}/groups`)).groups,

  listUserDevices: async (poolId: string, userName: string): Promise<UserDevice[]> =>
    (await request<{ devices: UserDevice[] }>(`${userApiPath(poolId, userName)}/devices`)).devices,

  listUserSessions: async (poolId: string, userName: string): Promise<UserSession[]> =>
    (await request<{ sessions: UserSession[] }>(`${userApiPath(poolId, userName)}/sessions`))
      .sessions,

  revokeUserSession: (poolId: string, userName: string, sessionId: string): Promise<void> =>
    request<void>(`${userApiPath(poolId, userName)}/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  setDeviceRemembered: (
    poolId: string,
    userName: string,
    deviceKey: string,
    isRemembered: boolean,
  ): Promise<void> =>
    request<void>(deviceApiPath(poolId, userName, deviceKey), {
      method: 'PUT',
      body: { isRemembered },
    }),

  forgetDevice: (poolId: string, userName: string, deviceKey: string): Promise<void> =>
    request<void>(deviceApiPath(poolId, userName, deviceKey), { method: 'DELETE' }),

  listAuthEvents: (
    poolId: string,
    userName: string,
    nextToken: string | null,
  ): Promise<UserAuthEventPage> => {
    const query = nextToken ? `?nextToken=${encodeURIComponent(nextToken)}` : '';
    return request<UserAuthEventPage>(`${userApiPath(poolId, userName)}/auth-events${query}`);
  },

  setEventFeedback: (
    poolId: string,
    userName: string,
    eventId: string,
    feedback: EventFeedback,
  ): Promise<void> =>
    request<void>(
      `${userApiPath(poolId, userName)}/auth-events/${encodeURIComponent(eventId)}/feedback`,
      { method: 'PUT', body: { feedback } },
    ),

  listGroups: async (poolId: string): Promise<CognitoGroup[]> =>
    (await request<{ groups: CognitoGroup[] }>(`${userPoolApiPath(poolId)}/groups`)).groups,

  getGroup: async (poolId: string, groupName: string): Promise<CognitoGroup> =>
    (await request<{ group: CognitoGroup }>(groupApiPath(poolId, groupName))).group,

  createGroup: async (poolId: string, input: CreateGroupInput): Promise<CognitoGroup> =>
    (
      await request<{ group: CognitoGroup }>(`${userPoolApiPath(poolId)}/groups`, {
        method: 'POST',
        body: input,
      })
    ).group,

  updateGroup: async (
    poolId: string,
    groupName: string,
    input: UpdateGroupInput,
  ): Promise<CognitoGroup> =>
    (
      await request<{ group: CognitoGroup }>(groupApiPath(poolId, groupName), {
        method: 'PUT',
        body: input,
      })
    ).group,

  deleteGroup: (poolId: string, groupName: string): Promise<void> =>
    request<void>(groupApiPath(poolId, groupName), { method: 'DELETE' }),

  listGroupMembers: async (poolId: string, groupName: string): Promise<CognitoUser[]> =>
    (await request<{ users: CognitoUser[] }>(`${groupApiPath(poolId, groupName)}/members`)).users,

  addUserToGroup: (poolId: string, groupName: string, userName: string): Promise<void> =>
    request<void>(memberApiPath(poolId, groupName, userName), { method: 'PUT' }),

  removeUserFromGroup: (poolId: string, groupName: string, userName: string): Promise<void> =>
    request<void>(memberApiPath(poolId, groupName, userName), { method: 'DELETE' }),

  listImportJobs: async (poolId: string): Promise<UserImportJob[]> =>
    (await request<{ importJobs: UserImportJob[] }>(`${userPoolApiPath(poolId)}/import-jobs`))
      .importJobs,

  createImportJob: async (poolId: string, input: CreateImportJobInput): Promise<UserImportJob> =>
    (
      await request<{ importJob: UserImportJob }>(`${userPoolApiPath(poolId)}/import-jobs`, {
        method: 'POST',
        body: input,
      })
    ).importJob,

  startImportJob: async (poolId: string, jobId: string): Promise<UserImportJob> =>
    (
      await request<{ importJob: UserImportJob }>(`${importJobApiPath(poolId, jobId)}/start`, {
        method: 'POST',
      })
    ).importJob,

  stopImportJob: async (poolId: string, jobId: string): Promise<UserImportJob> =>
    (
      await request<{ importJob: UserImportJob }>(`${importJobApiPath(poolId, jobId)}/stop`, {
        method: 'POST',
      })
    ).importJob,

  getCsvHeader: async (poolId: string): Promise<string[]> =>
    (await request<{ csvHeader: string[] }>(`${userPoolApiPath(poolId)}/csv-header`)).csvHeader,

  createImportRole: async (poolId: string, roleName: string): Promise<IamRoleOption> =>
    (
      await request<{ role: IamRoleOption }>(`${userPoolApiPath(poolId)}/import-roles`, {
        method: 'POST',
        body: { roleName },
      })
    ).role,

  /** The IAM module's role list, reduced to what the role pickers show. */
  listIamRoles: async (): Promise<IamRoleOption[]> =>
    (await request<{ roles: RoleListItem[] }>('/iam/roles')).roles.map(({ roleName, arn }) => ({
      roleName,
      arn,
    })),
};
