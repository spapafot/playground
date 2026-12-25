import {
  AdminCreateUserCommand,
  AdminDeleteUserAttributesCommand,
  AdminDisableUserCommand,
  AdminEnableUserCommand,
  AdminGetUserCommand,
  AdminListDevicesCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createUser,
  getUser,
  listUserDevices,
  listUsers,
  setUserEnabled,
  toCreateUserCommandInput,
  updateUserAttributes,
} from './users-service.js';

const POOL_ID = 'us-east-1_abc123';
const SUB = '11d15bc3-f349-46cb-9abf-3034d90bb3c7';
const CREATED = new Date('2026-11-20T10:00:00.000Z');

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});

beforeEach(() => {
  cognitoMock.reset();
});

describe('listUsers', () => {
  it('should map every page and pass the built filter', async () => {
    // Arrange
    cognitoMock
      .on(ListUsersCommand)
      .resolvesOnce({
        Users: [
          {
            Username: SUB,
            Attributes: [
              { Name: 'sub', Value: SUB },
              { Name: 'email_verified', Value: 'true' },
              { Name: 'email', Value: 'ana@example.com' },
            ],
            UserStatus: 'FORCE_CHANGE_PASSWORD',
            Enabled: true,
            UserCreateDate: CREATED,
            UserLastModifiedDate: CREATED,
          },
        ],
        PaginationToken: 'next',
      })
      .resolvesOnce({ Users: [{ Username: 'second', Enabled: false, UserStatus: 'CONFIRMED' }] });

    // Act
    const users = await listUsers(client, POOL_ID, { property: 'email', value: 'ana' });

    // Assert
    expect(users).toEqual([
      {
        userName: SUB,
        sub: SUB,
        email: 'ana@example.com',
        emailVerified: true,
        phoneNumber: null,
        phoneNumberVerified: null,
        userStatus: 'FORCE_CHANGE_PASSWORD',
        enabled: true,
        createdDate: CREATED.toISOString(),
        lastModifiedDate: CREATED.toISOString(),
        attributes: [
          { name: 'email', value: 'ana@example.com' },
          { name: 'email_verified', value: 'true' },
          { name: 'sub', value: SUB },
        ],
      },
      expect.objectContaining({ userName: 'second', enabled: false, attributes: [] }),
    ]);
    const calls = cognitoMock.commandCalls(ListUsersCommand);
    expect(calls[0]?.args[0].input).toMatchObject({ Filter: 'email ^= "ana"' });
    expect(calls[1]?.args[0].input).toMatchObject({ PaginationToken: 'next' });
  });

  it('should list everyone when there is no filter', async () => {
    cognitoMock.on(ListUsersCommand).resolves({ Users: [] });

    await listUsers(client, POOL_ID);

    expect(cognitoMock.commandCalls(ListUsersCommand)[0]?.args[0].input.Filter).toBeUndefined();
  });
});

describe('getUser', () => {
  it('should read the attributes from UserAttributes', async () => {
    cognitoMock.on(AdminGetUserCommand).resolves({
      Username: 'ana',
      UserAttributes: [{ Name: 'phone_number', Value: '+15555550100' }],
      UserStatus: 'CONFIRMED',
      Enabled: true,
    });

    const user = await getUser(client, POOL_ID, 'ana');

    expect(user).toMatchObject({ userName: 'ana', phoneNumber: '+15555550100', sub: null });
  });
});

describe('toCreateUserCommandInput', () => {
  it('should suppress the invitation and mark the email verified', () => {
    const input = toCreateUserCommandInput(POOL_ID, {
      userName: 'ana@example.com',
      email: 'ana@example.com',
      emailVerified: true,
      invitation: 'NONE',
    });

    expect(input).toEqual({
      UserPoolId: POOL_ID,
      Username: 'ana@example.com',
      UserAttributes: [
        { Name: 'email', Value: 'ana@example.com' },
        { Name: 'email_verified', Value: 'true' },
      ],
      TemporaryPassword: undefined,
      MessageAction: 'SUPPRESS',
    });
  });

  it('should send an email invitation with the temporary password that was set', () => {
    const input = toCreateUserCommandInput(POOL_ID, {
      userName: 'ana',
      email: 'ana@example.com',
      phoneNumber: '+15555550100',
      phoneNumberVerified: true,
      invitation: 'EMAIL',
      temporaryPassword: 'Passw0rd!',
    });

    expect(input).toMatchObject({
      DesiredDeliveryMediums: ['EMAIL'],
      TemporaryPassword: 'Passw0rd!',
      UserAttributes: [
        { Name: 'email', Value: 'ana@example.com' },
        { Name: 'phone_number', Value: '+15555550100' },
        { Name: 'phone_number_verified', Value: 'true' },
      ],
    });
    expect(input).not.toHaveProperty('MessageAction');
  });

  it('should send no attributes for a bare user name', () => {
    const input = toCreateUserCommandInput(POOL_ID, { userName: 'ana', invitation: 'NONE' });

    expect(input.UserAttributes).toBeUndefined();
  });
});

describe('createUser', () => {
  it('should answer the created user', async () => {
    cognitoMock.on(AdminCreateUserCommand).resolves({
      User: { Username: SUB, Attributes: [{ Name: 'sub', Value: SUB }], Enabled: true },
    });

    const user = await createUser(client, POOL_ID, { userName: 'ana@x.com', invitation: 'NONE' });

    expect(user.userName).toBe(SUB);
  });
});

describe('updateUserAttributes', () => {
  it('should update and then delete attributes', async () => {
    cognitoMock.on(AdminGetUserCommand).resolves({ Username: 'ana' });
    cognitoMock.on(AdminUpdateUserAttributesCommand).resolves({});
    cognitoMock.on(AdminDeleteUserAttributesCommand).resolves({});

    await updateUserAttributes(client, POOL_ID, 'ana', {
      attributes: [{ name: 'given_name', value: 'Ana' }],
      removedAttributeNames: ['family_name'],
    });

    expect(cognitoMock.commandCalls(AdminUpdateUserAttributesCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Username: 'ana',
      UserAttributes: [{ Name: 'given_name', Value: 'Ana' }],
    });
    expect(cognitoMock.commandCalls(AdminDeleteUserAttributesCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Username: 'ana',
      UserAttributeNames: ['family_name'],
    });
  });

  it('should not verify an email address that was changed elsewhere', async () => {
    cognitoMock.on(AdminGetUserCommand).resolves({
      Username: 'ana',
      UserAttributes: [
        { Name: 'email', Value: 'elsewhere@example.com' },
        { Name: 'email_verified', Value: 'false' },
      ],
    });
    cognitoMock.on(AdminUpdateUserAttributesCommand).resolves({});
    const loaded = [
      { name: 'email', value: 'ana@example.com' },
      { name: 'email_verified', value: 'false' },
    ];
    const save = (name: string, value: string) =>
      updateUserAttributes(
        client,
        POOL_ID,
        'ana',
        { attributes: [{ name, value }], removedAttributeNames: [] },
        loaded,
      );

    await expect(save('email_verified', 'true')).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
    });
    expect(cognitoMock.commandCalls(AdminUpdateUserAttributesCommand)).toHaveLength(0);
    await save('given_name', 'Ana');
    expect(cognitoMock.commandCalls(AdminUpdateUserAttributesCommand)).toHaveLength(1);
  });

  it('should give the changed attributes their old values when the removal fails', async () => {
    cognitoMock.on(AdminGetUserCommand).resolves({
      Username: 'ana',
      UserAttributes: [
        { Name: 'email', Value: 'old@example.com' },
        { Name: 'email_verified', Value: 'true' },
        { Name: 'family_name', Value: 'Silva' },
      ],
    });
    cognitoMock.on(AdminUpdateUserAttributesCommand).resolves({});
    cognitoMock
      .on(AdminDeleteUserAttributesCommand)
      .rejectsOnce(new Error('Attribute is required'))
      .resolves({});

    await expect(
      updateUserAttributes(client, POOL_ID, 'ana', {
        attributes: [
          { name: 'email', value: 'new@example.com' },
          { name: 'given_name', value: 'Ana' },
        ],
        removedAttributeNames: ['family_name'],
      }),
    ).rejects.toThrow('Attribute is required');

    const writes = cognitoMock.commandCalls(AdminUpdateUserAttributesCommand);
    expect(writes[1]?.args[0].input.UserAttributes).toEqual([
      { Name: 'email', Value: 'old@example.com' },
      { Name: 'email_verified', Value: 'true' },
    ]);
    const deletes = cognitoMock.commandCalls(AdminDeleteUserAttributesCommand);
    expect(deletes[1]?.args[0].input.UserAttributeNames).toEqual(['given_name']);
  });

  it('should make no call for empty changes', async () => {
    await updateUserAttributes(client, POOL_ID, 'ana', {
      attributes: [],
      removedAttributeNames: [],
    });

    expect(cognitoMock.calls()).toHaveLength(0);
  });
});

describe('setUserEnabled', () => {
  it('should disable or enable the user', async () => {
    cognitoMock.on(AdminDisableUserCommand).resolves({});
    cognitoMock.on(AdminEnableUserCommand).resolves({});

    await setUserEnabled(client, POOL_ID, 'ana', false);
    await setUserEnabled(client, POOL_ID, 'ana', true);

    expect(cognitoMock.commandCalls(AdminDisableUserCommand)).toHaveLength(1);
    expect(cognitoMock.commandCalls(AdminEnableUserCommand)).toHaveLength(1);
  });
});

describe('listUserDevices', () => {
  it('should map the device name and dates', async () => {
    cognitoMock.on(AdminListDevicesCommand).resolves({
      Devices: [
        {
          DeviceKey: 'us-east-1_device',
          DeviceAttributes: [
            { Name: 'device_name', Value: 'Laptop' },
            { Name: 'dev:device_remembered_status', Value: 'remembered' },
          ],
          DeviceCreateDate: CREATED,
          DeviceLastAuthenticatedDate: CREATED,
        },
      ],
    });

    const devices = await listUserDevices(client, POOL_ID, 'ana');

    expect(devices).toEqual([
      {
        deviceKey: 'us-east-1_device',
        deviceName: 'Laptop',
        isRemembered: true,
        createdDate: CREATED.toISOString(),
        lastModifiedDate: null,
        lastAuthenticatedDate: CREATED.toISOString(),
        attributes: [
          { name: 'dev:device_remembered_status', value: 'remembered' },
          { name: 'device_name', value: 'Laptop' },
        ],
      },
    ]);
  });
});
