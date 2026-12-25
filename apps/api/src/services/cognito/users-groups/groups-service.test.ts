import {
  AdminAddUserToGroupCommand,
  AdminListGroupsForUserCommand,
  CognitoIdentityProviderClient,
  CreateGroupCommand,
  GetGroupCommand,
  ListGroupsCommand,
  ListUsersInGroupCommand,
  UpdateGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addUserToGroup,
  createGroup,
  listGroupMembers,
  listGroups,
  listGroupsForUser,
  updateGroup,
} from './groups-service.js';

const POOL_ID = 'us-east-1_abc123';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/admins';
const CREATED = new Date('2026-11-20T10:00:00.000Z');

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});

beforeEach(() => {
  cognitoMock.reset();
});

describe('listGroups', () => {
  it('should map every page, with null for missing values', async () => {
    cognitoMock
      .on(ListGroupsCommand)
      .resolvesOnce({
        Groups: [
          {
            GroupName: 'admins',
            Description: 'Admins',
            RoleArn: ROLE_ARN,
            Precedence: 0,
            CreationDate: CREATED,
            LastModifiedDate: CREATED,
          },
        ],
        NextToken: 'next',
      })
      .resolvesOnce({ Groups: [{ GroupName: 'readers' }] });

    const groups = await listGroups(client, POOL_ID);

    expect(groups).toEqual([
      {
        groupName: 'admins',
        description: 'Admins',
        roleArn: ROLE_ARN,
        precedence: 0,
        creationDate: CREATED.toISOString(),
        lastModifiedDate: CREATED.toISOString(),
      },
      {
        groupName: 'readers',
        description: null,
        roleArn: null,
        precedence: null,
        creationDate: null,
        lastModifiedDate: null,
      },
    ]);
  });
});

describe('createGroup', () => {
  it('should leave out empty optional values', async () => {
    cognitoMock.on(CreateGroupCommand).resolves({ Group: { GroupName: 'admins' } });

    await createGroup(client, POOL_ID, { groupName: 'admins', description: '', roleArn: '' });

    expect(cognitoMock.commandCalls(CreateGroupCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      GroupName: 'admins',
      Description: undefined,
      RoleArn: undefined,
      Precedence: undefined,
    });
  });
});

describe('updateGroup', () => {
  beforeEach(() => {
    cognitoMock.on(GetGroupCommand).resolves({
      Group: { GroupName: 'admins', Description: 'Admins', RoleArn: ROLE_ARN, Precedence: 4 },
    });
  });

  it('should keep the current values of what is not in the request', async () => {
    cognitoMock.on(UpdateGroupCommand).resolves({ Group: { GroupName: 'admins' } });

    await updateGroup(client, POOL_ID, 'admins', { precedence: 0 });

    expect(cognitoMock.commandCalls(UpdateGroupCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      GroupName: 'admins',
      Description: 'Admins',
      RoleArn: ROLE_ARN,
      Precedence: 0,
    });
  });

  it('should send an empty description, which clears it', async () => {
    cognitoMock.on(UpdateGroupCommand).resolves({ Group: { GroupName: 'admins', Precedence: 1 } });

    const group = await updateGroup(client, POOL_ID, 'admins', { description: '', precedence: 1 });

    expect(cognitoMock.commandCalls(UpdateGroupCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      GroupName: 'admins',
      Description: '',
      RoleArn: ROLE_ARN,
      Precedence: 1,
    });
    expect(group.description).toBeNull();
  });
});

describe('memberships', () => {
  it('should list the members as users', async () => {
    cognitoMock.on(ListUsersInGroupCommand).resolves({
      Users: [{ Username: 'ana', UserStatus: 'CONFIRMED', Enabled: true }],
    });

    const members = await listGroupMembers(client, POOL_ID, 'admins');

    expect(members.map((member) => member.userName)).toEqual(['ana']);
  });

  it('should list the groups of a user', async () => {
    cognitoMock.on(AdminListGroupsForUserCommand).resolves({ Groups: [{ GroupName: 'admins' }] });

    const groups = await listGroupsForUser(client, POOL_ID, 'ana');

    expect(groups.map((group) => group.groupName)).toEqual(['admins']);
  });

  it('should add the user to the group', async () => {
    cognitoMock.on(AdminAddUserToGroupCommand).resolves({});

    await addUserToGroup(client, POOL_ID, 'admins', 'ana');

    expect(cognitoMock.commandCalls(AdminAddUserToGroupCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      GroupName: 'admins',
      Username: 'ana',
    });
  });
});
