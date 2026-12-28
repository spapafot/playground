import {
  type InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { cognitoKeys, useCognitoMutation } from '../cognito-queries';
import { usersGroupsApi } from './users-groups-api';
import type {
  CognitoGroup,
  CognitoUser,
  CreateGroupInput,
  CreateImportJobInput,
  CreateUserInput,
  EventFeedback,
  IamRoleOption,
  ImportJobStatus,
  UpdateGroupInput,
  UserAction,
  UserAttributeChanges,
  UserAuthEventPage,
  UserDevice,
  UserSession,
  UserFilter,
  UserImportJob,
} from './users-groups-types';

/** How often the import jobs refresh while one of them runs. */
export const IMPORT_POLL_INTERVAL_MS = 2000;
const RUNNING_IMPORT_STATUSES: ReadonlySet<ImportJobStatus> = new Set([
  'Pending',
  'InProgress',
  'Stopping',
]);
/** The IAM pages' own role queries start with this key; a new import role refreshes them. */
const IAM_QUERY_KEY = ['iam'] as const;

/**
 * Keys under the pool, so invalidating users(poolId) refreshes every user list and user page,
 * and groups(poolId) every group list and group page.
 */
export const usersGroupsKeys = {
  users: (poolId: string) => cognitoKeys.poolPart(poolId, 'users'),
  // An empty search lists everyone whatever the property, so those searches share one key
  userList: (poolId: string, filter: UserFilter | undefined) =>
    filter && filter.value.trim() !== ''
      ? cognitoKeys.poolPart(poolId, 'users', 'list', filter.property, filter.value.trim())
      : cognitoKeys.poolPart(poolId, 'users', 'list'),
  user: (poolId: string, userName: string) =>
    cognitoKeys.poolPart(poolId, 'users', 'detail', userName),
  userGroups: (poolId: string, userName: string) =>
    cognitoKeys.poolPart(poolId, 'users', 'detail', userName, 'groups'),
  userDevices: (poolId: string, userName: string) =>
    cognitoKeys.poolPart(poolId, 'users', 'detail', userName, 'devices'),
  userSessions: (poolId: string, userName: string) =>
    cognitoKeys.poolPart(poolId, 'users', 'detail', userName, 'sessions'),
  userAuthEvents: (poolId: string, userName: string) =>
    cognitoKeys.poolPart(poolId, 'users', 'detail', userName, 'auth-events'),
  groups: (poolId: string) => cognitoKeys.poolPart(poolId, 'groups'),
  groupList: (poolId: string) => cognitoKeys.poolPart(poolId, 'groups', 'list'),
  group: (poolId: string, groupName: string) =>
    cognitoKeys.poolPart(poolId, 'groups', 'detail', groupName),
  groupMembers: (poolId: string, groupName: string) =>
    cognitoKeys.poolPart(poolId, 'groups', 'detail', groupName, 'members'),
  importJobs: (poolId: string) => cognitoKeys.poolPart(poolId, 'import-jobs'),
  iamRoles: [...cognitoKeys.all, 'iam-roles'] as const,
};

export function isImportJobRunning(job: UserImportJob): boolean {
  return RUNNING_IMPORT_STATUSES.has(job.status);
}

export function useUsers(
  poolId: string,
  filter: UserFilter | undefined,
): UseQueryResult<CognitoUser[], ApiError> {
  return useQuery<CognitoUser[], ApiError>({
    queryKey: usersGroupsKeys.userList(poolId, filter),
    queryFn: () => usersGroupsApi.listUsers(poolId, filter),
    // Keeps the rows on screen while the next search loads
    placeholderData: keepPreviousData,
  });
}

export function useUser(poolId: string, userName: string): UseQueryResult<CognitoUser, ApiError> {
  return useQuery<CognitoUser, ApiError>({
    queryKey: usersGroupsKeys.user(poolId, userName),
    queryFn: () => usersGroupsApi.getUser(poolId, userName),
  });
}

export function useUserGroups(
  poolId: string,
  userName: string,
): UseQueryResult<CognitoGroup[], ApiError> {
  return useQuery<CognitoGroup[], ApiError>({
    queryKey: usersGroupsKeys.userGroups(poolId, userName),
    queryFn: () => usersGroupsApi.listUserGroups(poolId, userName),
  });
}

/** AdminListDevices fails unless the pool tracks devices; only call it for such pools. */
export function useUserDevices(
  poolId: string,
  userName: string,
): UseQueryResult<UserDevice[], ApiError> {
  return useQuery<UserDevice[], ApiError>({
    queryKey: usersGroupsKeys.userDevices(poolId, userName),
    queryFn: () => usersGroupsApi.listUserDevices(poolId, userName),
  });
}

export interface DeviceStatusChange {
  deviceKey: string;
  isRemembered: boolean;
}

export function useSetDeviceRemembered(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, DeviceStatusChange> {
  return useCognitoMutation(
    ({ deviceKey, isRemembered }: DeviceStatusChange) =>
      usersGroupsApi.setDeviceRemembered(poolId, userName, deviceKey, isRemembered),
    () => [usersGroupsKeys.userDevices(poolId, userName)],
  );
}

export function useForgetDevice(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, string> {
  return useCognitoMutation(
    (deviceKey: string) => usersGroupsApi.forgetDevice(poolId, userName, deviceKey),
    () => [usersGroupsKeys.userDevices(poolId, userName)],
  );
}

/** AdminListUserSessions fails unless the pool tracks sessions; only call it for such pools. */
export function useUserSessions(
  poolId: string,
  userName: string,
): UseQueryResult<UserSession[], ApiError> {
  return useQuery<UserSession[], ApiError>({
    queryKey: usersGroupsKeys.userSessions(poolId, userName),
    queryFn: () => usersGroupsApi.listUserSessions(poolId, userName),
  });
}

export function useRevokeUserSession(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, string> {
  return useCognitoMutation(
    (sessionId: string) => usersGroupsApi.revokeUserSession(poolId, userName, sessionId),
    () => [usersGroupsKeys.userSessions(poolId, userName)],
  );
}

/** AdminListUserAuthEvents fails while threat protection is off; only call it when it is on. */
export function useUserAuthEvents(
  poolId: string,
  userName: string,
): UseInfiniteQueryResult<InfiniteData<UserAuthEventPage>, ApiError> {
  return useInfiniteQuery({
    queryKey: usersGroupsKeys.userAuthEvents(poolId, userName),
    queryFn: ({ pageParam }) => usersGroupsApi.listAuthEvents(poolId, userName, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextToken,
  });
}

export interface EventFeedbackInput {
  eventId: string;
  feedback: EventFeedback;
}

export function useSetEventFeedback(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, EventFeedbackInput> {
  return useCognitoMutation(
    ({ eventId, feedback }: EventFeedbackInput) =>
      usersGroupsApi.setEventFeedback(poolId, userName, eventId, feedback),
    () => [usersGroupsKeys.userAuthEvents(poolId, userName)],
  );
}

export function useGroups(poolId: string): UseQueryResult<CognitoGroup[], ApiError> {
  return useQuery<CognitoGroup[], ApiError>({
    queryKey: usersGroupsKeys.groupList(poolId),
    queryFn: () => usersGroupsApi.listGroups(poolId),
  });
}

export function useGroup(
  poolId: string,
  groupName: string,
): UseQueryResult<CognitoGroup, ApiError> {
  return useQuery<CognitoGroup, ApiError>({
    queryKey: usersGroupsKeys.group(poolId, groupName),
    queryFn: () => usersGroupsApi.getGroup(poolId, groupName),
  });
}

export function useGroupMembers(
  poolId: string,
  groupName: string,
): UseQueryResult<CognitoUser[], ApiError> {
  return useQuery<CognitoUser[], ApiError>({
    queryKey: usersGroupsKeys.groupMembers(poolId, groupName),
    queryFn: () => usersGroupsApi.listGroupMembers(poolId, groupName),
  });
}

export function useImportJobs(poolId: string): UseQueryResult<UserImportJob[], ApiError> {
  return useQuery<UserImportJob[], ApiError>({
    queryKey: usersGroupsKeys.importJobs(poolId),
    queryFn: () => usersGroupsApi.listImportJobs(poolId),
    refetchInterval: (query) =>
      query.state.data?.some(isImportJobRunning) ? IMPORT_POLL_INTERVAL_MS : false,
  });
}

export function useIamRoles(): UseQueryResult<IamRoleOption[], ApiError> {
  return useQuery<IamRoleOption[], ApiError>({
    queryKey: usersGroupsKeys.iamRoles,
    queryFn: usersGroupsApi.listIamRoles,
  });
}

export function useCreateUser(
  poolId: string,
): UseMutationResult<CognitoUser, ApiError, CreateUserInput> {
  return useCognitoMutation(
    (input: CreateUserInput) => usersGroupsApi.createUser(poolId, input),
    () => [usersGroupsKeys.users(poolId)],
  );
}

export function useDeleteUser(poolId: string): UseMutationResult<void, ApiError, string> {
  return useCognitoMutation(
    (userName: string) => usersGroupsApi.deleteUser(poolId, userName),
    () => [usersGroupsKeys.users(poolId), usersGroupsKeys.groups(poolId)],
    (userName) => [usersGroupsKeys.user(poolId, userName)],
  );
}

export function useUpdateUserAttributes(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, UserAttributeChanges> {
  return useCognitoMutation(
    (changes: UserAttributeChanges) =>
      usersGroupsApi.updateUserAttributes(poolId, userName, changes),
    () => [usersGroupsKeys.users(poolId), usersGroupsKeys.groups(poolId)],
  );
}

export function useUserAction(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, UserAction> {
  return useCognitoMutation(
    (action: UserAction) => usersGroupsApi.runUserAction(poolId, userName, action),
    () => [usersGroupsKeys.users(poolId), usersGroupsKeys.groups(poolId)],
  );
}

export function useSetUserPassword(
  poolId: string,
  userName: string,
): UseMutationResult<void, ApiError, { password: string; permanent: boolean }> {
  return useCognitoMutation(
    (input: { password: string; permanent: boolean }) =>
      usersGroupsApi.setUserPassword(poolId, userName, input),
    () => [usersGroupsKeys.users(poolId)],
  );
}

export interface Membership {
  groupName: string;
  userName: string;
}

export function useAddUserToGroup(poolId: string): UseMutationResult<void, ApiError, Membership> {
  return useCognitoMutation(
    ({ groupName, userName }: Membership) =>
      usersGroupsApi.addUserToGroup(poolId, groupName, userName),
    () => [usersGroupsKeys.users(poolId), usersGroupsKeys.groups(poolId)],
  );
}

export function useRemoveUserFromGroup(
  poolId: string,
): UseMutationResult<void, ApiError, Membership> {
  return useCognitoMutation(
    ({ groupName, userName }: Membership) =>
      usersGroupsApi.removeUserFromGroup(poolId, groupName, userName),
    () => [usersGroupsKeys.users(poolId), usersGroupsKeys.groups(poolId)],
  );
}

export function useCreateGroup(
  poolId: string,
): UseMutationResult<CognitoGroup, ApiError, CreateGroupInput> {
  return useCognitoMutation(
    (input: CreateGroupInput) => usersGroupsApi.createGroup(poolId, input),
    () => [usersGroupsKeys.groups(poolId)],
  );
}

export function useUpdateGroup(
  poolId: string,
  groupName: string,
): UseMutationResult<CognitoGroup, ApiError, UpdateGroupInput> {
  return useCognitoMutation(
    (input: UpdateGroupInput) => usersGroupsApi.updateGroup(poolId, groupName, input),
    () => [usersGroupsKeys.groups(poolId), usersGroupsKeys.users(poolId)],
  );
}

export function useDeleteGroup(poolId: string): UseMutationResult<void, ApiError, string> {
  return useCognitoMutation(
    (groupName: string) => usersGroupsApi.deleteGroup(poolId, groupName),
    () => [usersGroupsKeys.groups(poolId), usersGroupsKeys.users(poolId)],
    (groupName) => [usersGroupsKeys.group(poolId, groupName)],
  );
}

export function useCreateImportJob(
  poolId: string,
): UseMutationResult<UserImportJob, ApiError, CreateImportJobInput> {
  return useCognitoMutation(
    (input: CreateImportJobInput) => usersGroupsApi.createImportJob(poolId, input),
    () => [usersGroupsKeys.importJobs(poolId)],
  );
}

export function useStartImportJob(
  poolId: string,
): UseMutationResult<UserImportJob, ApiError, string> {
  return useCognitoMutation(
    (jobId: string) => usersGroupsApi.startImportJob(poolId, jobId),
    () => [usersGroupsKeys.importJobs(poolId)],
  );
}

export function useStopImportJob(
  poolId: string,
): UseMutationResult<UserImportJob, ApiError, string> {
  return useCognitoMutation(
    (jobId: string) => usersGroupsApi.stopImportJob(poolId, jobId),
    () => [usersGroupsKeys.importJobs(poolId), usersGroupsKeys.users(poolId)],
  );
}

export function useCreateImportRole(
  poolId: string,
): UseMutationResult<IamRoleOption, ApiError, string> {
  return useCognitoMutation(
    (roleName: string) => usersGroupsApi.createImportRole(poolId, roleName),
    () => [usersGroupsKeys.iamRoles, IAM_QUERY_KEY],
  );
}
