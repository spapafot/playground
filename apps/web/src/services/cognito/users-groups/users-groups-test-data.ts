import { cognitoApiUrls, TEST_POOL_ID } from '../cognito-test-data';
import type {
  CognitoGroup,
  CognitoUser,
  UserAuthEvent,
  UserDevice,
  UserSession,
  UserImportJob,
} from './users-groups-types';

const CREATED_AT = '2026-11-20T10:00:00.000Z';
export const TEST_SUB = '11d15bc3-f349-46cb-9abf-3034d90bb3c7';
export const TEST_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cog-users-role';

function poolUrl(): string {
  return cognitoApiUrls.userPool(TEST_POOL_ID);
}

/** URLs the web calls, with the /api prefix the fetch stub sees. */
export const usersGroupsApiUrls = {
  users: (query = '') => `${poolUrl()}/users${query}`,
  user: (userName: string) => `${poolUrl()}/users/${encodeURIComponent(userName)}`,
  userGroups: (userName: string) => `${poolUrl()}/users/${encodeURIComponent(userName)}/groups`,
  userDevices: (userName: string) => `${poolUrl()}/users/${encodeURIComponent(userName)}/devices`,
  userDevice: (userName: string, deviceKey: string) =>
    `${poolUrl()}/users/${encodeURIComponent(userName)}/devices/${encodeURIComponent(deviceKey)}`,
  userSessions: (userName: string) => `${poolUrl()}/users/${encodeURIComponent(userName)}/sessions`,
  userSession: (userName: string, sessionId: string) =>
    `${poolUrl()}/users/${encodeURIComponent(userName)}/sessions/${sessionId}`,
  userAuthEvents: (userName: string, query = '') =>
    `${poolUrl()}/users/${encodeURIComponent(userName)}/auth-events${query}`,
  eventFeedback: (userName: string, eventId: string) =>
    `${poolUrl()}/users/${encodeURIComponent(userName)}/auth-events/${eventId}/feedback`,
  userAction: (userName: string, action: string) =>
    `${poolUrl()}/users/${encodeURIComponent(userName)}/${action}`,
  groups: () => `${poolUrl()}/groups`,
  group: (groupName: string) => `${poolUrl()}/groups/${encodeURIComponent(groupName)}`,
  groupMembers: (groupName: string) =>
    `${poolUrl()}/groups/${encodeURIComponent(groupName)}/members`,
  member: (groupName: string, userName: string) =>
    `${poolUrl()}/groups/${encodeURIComponent(groupName)}/members/${encodeURIComponent(userName)}`,
  importJobs: () => `${poolUrl()}/import-jobs`,
  importJobAction: (jobId: string, action: 'start' | 'stop') =>
    `${poolUrl()}/import-jobs/${jobId}/${action}`,
  csvHeader: () => `${poolUrl()}/csv-header`,
  importRoles: () => `${poolUrl()}/import-roles`,
  iamRoles: '/api/iam/roles',
};

/** A user of an email pool: its user name is its sub. */
export function createTestUser(overrides: Partial<CognitoUser> = {}): CognitoUser {
  const userName = overrides.userName ?? TEST_SUB;
  const sub = overrides.sub ?? userName;
  const email = overrides.email === undefined ? 'ana@example.com' : overrides.email;
  return {
    userName,
    sub,
    email,
    emailVerified: email === null ? null : true,
    phoneNumber: null,
    phoneNumberVerified: null,
    userStatus: 'FORCE_CHANGE_PASSWORD',
    enabled: true,
    createdDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    attributes: [
      ...(email === null
        ? []
        : [
            { name: 'email', value: email },
            { name: 'email_verified', value: 'true' },
          ]),
      { name: 'sub', value: sub },
    ],
    ...overrides,
  };
}

export function createTestGroup(overrides: Partial<CognitoGroup> = {}): CognitoGroup {
  return {
    groupName: 'admins',
    description: 'Administrators',
    roleArn: null,
    precedence: 1,
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    ...overrides,
  };
}

export function createTestDevice(overrides: Partial<UserDevice> = {}): UserDevice {
  return {
    deviceKey: 'us-east-1_11111111-2222-4333-8444-555555555555',
    deviceName: 'Laptop',
    isRemembered: false,
    createdDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    lastAuthenticatedDate: CREATED_AT,
    attributes: [],
    ...overrides,
  };
}

export function createTestSession(overrides: Partial<UserSession> = {}): UserSession {
  return {
    sessionId: 'tkn0123456789abcdefghijklmno',
    type: 'TOKEN',
    clientId: '1example23456789',
    createdDate: CREATED_AT,
    lastActiveDate: CREATED_AT,
    ...overrides,
  };
}

export function createTestAuthEvent(overrides: Partial<UserAuthEvent> = {}): UserAuthEvent {
  return {
    eventId: 'event-1',
    eventType: 'SignIn',
    creationDate: CREATED_AT,
    eventResponse: 'Pass',
    riskDecision: 'NoRisk',
    riskLevel: null,
    compromisedCredentialsDetected: false,
    challenges: [{ name: 'Password', response: 'Success' }],
    ipAddress: null,
    deviceName: null,
    city: null,
    country: null,
    feedback: null,
    ...overrides,
  };
}

export function createTestImportJob(overrides: Partial<UserImportJob> = {}): UserImportJob {
  return {
    jobId: 'import-T9KAARNV4h',
    jobName: 'lc-cog-users-import',
    status: 'Created',
    cloudWatchLogsRoleArn: TEST_ROLE_ARN,
    creationDate: CREATED_AT,
    startDate: null,
    completionDate: null,
    completionMessage: null,
    importedUsers: 0,
    skippedUsers: 0,
    failedUsers: 0,
    passwordHashingAlgorithm: null,
    ...overrides,
  };
}
