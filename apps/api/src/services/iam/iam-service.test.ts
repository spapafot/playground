import {
  AttachRolePolicyCommand,
  CreateAccessKeyCommand,
  CreateRoleCommand,
  DeleteAccessKeyCommand,
  DeletePolicyCommand,
  DeletePolicyVersionCommand,
  DeleteUserPermissionsBoundaryCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DeleteUserCommand,
  DetachGroupPolicyCommand,
  DetachRolePolicyCommand,
  DetachUserPolicyCommand,
  GetPolicyCommand,
  GetUserCommand,
  IAMClient,
  ListAccessKeysCommand,
  ListAttachedGroupPoliciesCommand,
  ListAttachedRolePoliciesCommand,
  ListAttachedUserPoliciesCommand,
  ListEntitiesForPolicyCommand,
  PutRolePolicyCommand,
  ListGroupPoliciesCommand,
  ListGroupsForUserCommand,
  AddRoleToInstanceProfileCommand,
  CreateInstanceProfileCommand,
  DeleteInstanceProfileCommand,
  ListInstanceProfilesForRoleCommand,
  ListPoliciesCommand,
  ListPolicyVersionsCommand,
  ListRolePoliciesCommand,
  ListUserPoliciesCommand,
  RemoveRoleFromInstanceProfileCommand,
  RemoveUserFromGroupCommand,
  TagUserCommand,
  UntagUserCommand,
  UpdateAccessKeyCommand,
  DeleteLoginProfileCommand,
  ListMFADevicesCommand,
  ListSSHPublicKeysCommand,
  ListServiceSpecificCredentialsCommand,
  ListSigningCertificatesCommand,
  DeactivateMFADeviceCommand,
  DeleteVirtualMFADeviceCommand,
  DeleteSSHPublicKeyCommand,
  DeleteServiceSpecificCredentialCommand,
  DeleteSigningCertificateCommand,
  CreateUserCommand,
  AddUserToGroupCommand,
  AttachUserPolicyCommand,
  PutUserPolicyCommand,
  GetUserPolicyCommand,
  GetLoginProfileCommand,
  CreateLoginProfileCommand,
} from '@aws-sdk/client-iam';
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIamService } from './iam-service.js';
import { iamError } from './iam-test-context.js';

const CALLER_KEY_ID = 'EMULATORCALLERKEY';
const ROLE_NAME = 'lambda-role';
const USER_NAME = 'developer';
const POLICY_ARN = 'arn:aws:iam::000000000000:policy/orders';
const AWS_POLICY_ARN = 'arn:aws:iam::aws:policy/ReadOnlyAccess';
const CREATED = new Date('2026-11-14T10:00:00.000Z');

const iamMock = mockClient(IAMClient);
const stsMock = mockClient(STSClient);
const SIGNING_USER_NAME = 'emulator';
const service = createIamService(
  () =>
    new IAMClient({
      region: 'us-east-1',
      credentials: { accessKeyId: CALLER_KEY_ID, secretAccessKey: 'secret' },
    }),
  () => new STSClient({ region: 'us-east-1' }),
);

beforeEach(() => {
  iamMock.reset();
  stsMock.reset();
  stsMock.on(GetCallerIdentityCommand).resolves({
    Arn: `arn:aws:iam::000000000000:user/${SIGNING_USER_NAME}`,
  });
  // The signing user is in no group and has no policies unless a test says otherwise
  iamMock.on(ListGroupsForUserCommand, { UserName: SIGNING_USER_NAME }).resolves({ Groups: [] });
  iamMock
    .on(ListAttachedUserPoliciesCommand, { UserName: SIGNING_USER_NAME })
    .resolves({ AttachedPolicies: [] });
  iamMock.on(GetUserCommand, { UserName: SIGNING_USER_NAME }).resolves({
    User: {
      UserName: SIGNING_USER_NAME,
      Path: '/',
      UserId: 'AIDA0',
      Arn: 'arn:aws:iam::000000000000:user/emulator',
      CreateDate: CREATED,
    },
  });
});

const CREATED_ROLE = {
  RoleName: ROLE_NAME,
  RoleId: 'AROA1',
  Arn: `arn:aws:iam::000000000000:role/${ROLE_NAME}`,
  Path: '/',
  CreateDate: CREATED,
};

describe('createRole', () => {
  it('should create the role and then attach each policy', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: ROLE_NAME,
        RoleId: 'AROA1',
        Arn: `arn:aws:iam::000000000000:role/${ROLE_NAME}`,
        Path: '/',
        CreateDate: CREATED,
      },
    });
    iamMock.on(ListAttachedRolePoliciesCommand).resolves({ AttachedPolicies: [] });
    iamMock.on(AttachRolePolicyCommand).resolves({});

    // Act
    const role = await service.createRole({
      roleName: ROLE_NAME,
      trustPolicy: '{}',
      description: '',
      tags: { team: 'payments' },
      policyArns: [POLICY_ARN, AWS_POLICY_ARN],
    });

    // Assert
    expect(role.roleName).toBe(ROLE_NAME);
    expect(iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: ROLE_NAME,
      AssumeRolePolicyDocument: '{}',
      Description: undefined,
      Path: undefined,
      MaxSessionDuration: undefined,
      PermissionsBoundary: undefined,
      Tags: [{ Key: 'team', Value: 'payments' }],
    });
    expect(
      iamMock.commandCalls(AttachRolePolicyCommand).map((call) => call.args[0].input.PolicyArn),
    ).toEqual([POLICY_ARN, AWS_POLICY_ARN]);
  });

  it('should embed the inline policy chosen in the wizard', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: CREATED_ROLE });
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    await service.createRole({
      roleName: ROLE_NAME,
      trustPolicy: '{}',
      inlinePolicy: { policyName: 'logs', document: '{"Version":"2012-10-17"}' },
    });

    // Assert
    expect(iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input).toEqual({
      RoleName: ROLE_NAME,
      PolicyName: 'logs',
      PolicyDocument: '{"Version":"2012-10-17"}',
    });
  });

  it('should delete the new role again when its inline policy is refused', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: CREATED_ROLE });
    iamMock
      .on(PutRolePolicyCommand)
      .rejects(
        Object.assign(new Error('Syntax errors in policy.'), { name: 'MalformedPolicyDocument' }),
      );
    iamMock.on(ListAttachedRolePoliciesCommand).resolves({ AttachedPolicies: [] });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
    iamMock.on(ListInstanceProfilesForRoleCommand).resolves({ InstanceProfiles: [] });
    iamMock.on(DeleteRoleCommand).resolves({});

    // Act
    const creation = service.createRole({
      roleName: ROLE_NAME,
      trustPolicy: '{}',
      inlinePolicy: { policyName: 'logs', document: '{}' },
    });

    // Assert
    await expect(creation).rejects.toThrow('Syntax errors in policy.');
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: ROLE_NAME,
    });
  });
});

describe('createRole for EC2', () => {
  const EC2_TRUST_POLICY = JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Principal: { Service: ['ec2.amazonaws.com'] }, Action: 'sts:AssumeRole' },
    ],
  });
  const PROFILE = {
    InstanceProfileName: ROLE_NAME,
    InstanceProfileId: 'AIPA1',
    Arn: `arn:aws:iam::000000000000:instance-profile/${ROLE_NAME}`,
    Path: '/',
    CreateDate: CREATED,
    Roles: [],
  };

  beforeEach(() => {
    iamMock.on(CreateRoleCommand).resolves({ Role: CREATED_ROLE });
    iamMock.on(CreateInstanceProfileCommand).resolves({ InstanceProfile: PROFILE });
    iamMock.on(AddRoleToInstanceProfileCommand).resolves({});
    iamMock.on(ListAttachedRolePoliciesCommand).resolves({ AttachedPolicies: [] });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
    iamMock.on(ListInstanceProfilesForRoleCommand).resolves({ InstanceProfiles: [] });
    iamMock.on(DeleteInstanceProfileCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});
  });

  it('should give the role an instance profile with its name', async () => {
    // Act
    const role = await service.createRole({
      roleName: ROLE_NAME,
      trustPolicy: EC2_TRUST_POLICY,
      path: '/apps/',
    });

    // Assert
    expect(role.instanceProfileArns).toEqual([PROFILE.Arn]);
    expect(iamMock.commandCalls(CreateInstanceProfileCommand)[0]?.args[0].input).toEqual({
      InstanceProfileName: ROLE_NAME,
      Path: '/apps/',
    });
    expect(iamMock.commandCalls(AddRoleToInstanceProfileCommand)[0]?.args[0].input).toEqual({
      InstanceProfileName: ROLE_NAME,
      RoleName: ROLE_NAME,
    });
  });

  it('should make no instance profile for another service', async () => {
    // Act
    const role = await service.createRole({
      roleName: ROLE_NAME,
      trustPolicy: EC2_TRUST_POLICY.replace('ec2.', 'lambda.'),
    });

    // Assert
    expect(role.instanceProfileArns).toEqual([]);
    expect(iamMock.commandCalls(CreateInstanceProfileCommand)).toHaveLength(0);
  });

  it('should delete the role and keep the profile that has its name already', async () => {
    // Arrange
    iamMock
      .on(CreateInstanceProfileCommand)
      .rejects(new Error('Instance Profile lambda-role already exists.'));

    // Act
    const creation = service.createRole({ roleName: ROLE_NAME, trustPolicy: EC2_TRUST_POLICY });

    // Assert
    await expect(creation).rejects.toThrow('already exists');
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteInstanceProfileCommand)).toHaveLength(0);
  });

  it('should delete the role and the new profile when the profile cannot take the role', async () => {
    // Arrange
    iamMock.on(AddRoleToInstanceProfileCommand).rejects(new Error('Limit exceeded.'));

    // Act
    const creation = service.createRole({ roleName: ROLE_NAME, trustPolicy: EC2_TRUST_POLICY });

    // Assert
    await expect(creation).rejects.toThrow('Limit exceeded.');
    expect(iamMock.commandCalls(DeleteInstanceProfileCommand)[0]?.args[0].input).toEqual({
      InstanceProfileName: ROLE_NAME,
    });
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
  });

  it('should change nothing when the role is also in a profile with another name', async () => {
    // Arrange
    iamMock.on(ListInstanceProfilesForRoleCommand).resolves({
      InstanceProfiles: [PROFILE, { ...PROFILE, InstanceProfileName: 'shared' }],
    });

    // Act
    const deletion = service.deleteRole(ROLE_NAME);

    // Assert
    await expect(deletion).rejects.toMatchObject({
      name: 'DeleteConflict',
      message: expect.stringContaining('is in the instance profile shared.') as string,
    });
    // Reads only: the guard for service-linked roles, then the instance profiles
    expect(iamMock.calls().map((call) => call.args[0].constructor.name)).toEqual([
      'GetRoleCommand',
      'ListInstanceProfilesForRoleCommand',
    ]);
  });
});

describe('deleteRole', () => {
  it('should delete the policies and the instance profile of the role before the role', async () => {
    // Arrange
    iamMock.on(ListAttachedRolePoliciesCommand).resolves({
      AttachedPolicies: [{ PolicyName: 'orders', PolicyArn: POLICY_ARN }],
    });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['inline'] });
    iamMock.on(ListInstanceProfilesForRoleCommand).resolves({
      InstanceProfiles: [
        {
          InstanceProfileName: ROLE_NAME,
          InstanceProfileId: 'AIPA1',
          Arn: 'arn',
          Path: '/',
          CreateDate: CREATED,
          Roles: [],
        },
      ],
    });

    // Act
    await service.deleteRole(ROLE_NAME);

    // Assert
    expect(iamMock.commandCalls(DetachRolePolicyCommand)[0]?.args[0].input).toEqual({
      RoleName: ROLE_NAME,
      PolicyArn: POLICY_ARN,
    });
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)[0]?.args[0].input.PolicyName).toBe(
      'inline',
    );
    expect(iamMock.commandCalls(RemoveRoleFromInstanceProfileCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteInstanceProfileCommand)[0]?.args[0].input).toEqual({
      InstanceProfileName: ROLE_NAME,
    });
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
  });
});

describe('revokeSessions', () => {
  it('should deny everything to sessions issued before now with the console policy name', async () => {
    // Arrange
    const now = new Date('2026-12-19T09:00:00.000Z');
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    await service.revokeSessions(ROLE_NAME, now);

    // Assert
    const input = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(input?.PolicyName).toBe('AWSRevokeOlderSessions');
    expect(JSON.parse(input?.PolicyDocument ?? '{}')).toEqual({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Deny',
          Action: ['*'],
          Resource: ['*'],
          Condition: { DateLessThan: { 'aws:TokenIssueTime': '2026-12-19T09:00:00.000Z' } },
        },
      ],
    });
  });
});

describe('listPolicies', () => {
  it('should fetch descriptions for customer managed policies only', async () => {
    // Arrange
    iamMock.on(ListPoliciesCommand).resolves({
      Policies: [
        { PolicyName: 'ReadOnlyAccess', Arn: AWS_POLICY_ARN, Path: '/' },
        { PolicyName: 'orders', Arn: POLICY_ARN, Path: '/' },
      ],
    });
    iamMock.on(GetPolicyCommand).resolves({
      Policy: { PolicyName: 'orders', Arn: POLICY_ARN, Path: '/', Description: 'Orders' },
    });

    // Act
    const policies = await service.listPolicies();

    // Assert
    expect(policies.map((policy) => [policy.policyName, policy.type, policy.description])).toEqual([
      ['ReadOnlyAccess', 'AWS managed', null],
      ['orders', 'Customer managed', 'Orders'],
    ]);
    expect(iamMock.commandCalls(GetPolicyCommand)).toHaveLength(1);
  });
});

describe('deletePolicy', () => {
  it('should detach the policy everywhere, remove it as a boundary and delete other versions first', async () => {
    // Arrange
    iamMock.on(ListEntitiesForPolicyCommand, { PolicyUsageFilter: 'PermissionsPolicy' }).resolves({
      PolicyRoles: [{ RoleName: ROLE_NAME, RoleId: 'AROA1' }],
      PolicyUsers: [{ UserName: USER_NAME, UserId: 'AIDA1' }],
      PolicyGroups: [{ GroupName: 'readers', GroupId: 'AGPA1' }],
    });
    iamMock
      .on(ListEntitiesForPolicyCommand, { PolicyUsageFilter: 'PermissionsBoundary' })
      .resolves({ PolicyUsers: [{ UserName: 'bounded-user', UserId: 'AIDA2' }] });
    iamMock.on(ListPolicyVersionsCommand).resolves({
      Versions: [
        { VersionId: 'v2', IsDefaultVersion: true },
        { VersionId: 'v1', IsDefaultVersion: false },
      ],
    });

    // Act
    await service.deletePolicy(POLICY_ARN);

    // Assert
    expect(iamMock.commandCalls(DetachRolePolicyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DetachUserPolicyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DetachGroupPolicyCommand)).toHaveLength(1);
    expect(
      iamMock.commandCalls(DeleteUserPermissionsBoundaryCommand).map((call) => call.args[0].input),
    ).toEqual([{ UserName: 'bounded-user' }]);
    expect(
      iamMock.commandCalls(DeletePolicyVersionCommand).map((call) => call.args[0].input.VersionId),
    ).toEqual(['v1']);
    expect(iamMock.commandCalls(DeletePolicyCommand)).toHaveLength(1);
  });
});

describe('listUserPolicies', () => {
  it('should list direct, inline and group policies with where they come from', async () => {
    // Arrange
    iamMock.on(ListPoliciesCommand).resolves({
      Policies: [{ PolicyName: 'orders', Arn: POLICY_ARN, Path: '/', AttachmentCount: 2 }],
    });
    iamMock.on(ListGroupsForUserCommand).resolves({
      Groups: [
        { GroupName: 'readers', GroupId: 'AGPA1', Arn: 'arn', Path: '/', CreateDate: CREATED },
      ],
    });
    iamMock.on(ListAttachedUserPoliciesCommand).resolves({
      AttachedPolicies: [{ PolicyName: 'orders', PolicyArn: POLICY_ARN }],
    });
    iamMock.on(ListUserPoliciesCommand).resolves({ PolicyNames: ['inline'] });
    iamMock.on(ListAttachedGroupPoliciesCommand).resolves({
      AttachedPolicies: [{ PolicyName: 'ReadOnlyAccess', PolicyArn: AWS_POLICY_ARN }],
    });
    iamMock.on(ListGroupPoliciesCommand).resolves({ PolicyNames: [] });

    // Act
    const policies = await service.listUserPolicies(USER_NAME);

    // Assert
    expect(policies).toEqual([
      {
        policyName: 'orders',
        policyArn: POLICY_ARN,
        type: 'Customer managed',
        attachmentCount: 2,
        viaGroupName: null,
      },
      {
        policyName: 'inline',
        policyArn: null,
        type: 'Customer inline',
        attachmentCount: null,
        viaGroupName: null,
      },
      {
        policyName: 'ReadOnlyAccess',
        policyArn: AWS_POLICY_ARN,
        type: 'AWS managed',
        attachmentCount: null,
        viaGroupName: 'readers',
      },
    ]);
  });
});

describe('access keys', () => {
  it('should tag the user with the description of a new key', async () => {
    // Arrange
    iamMock.on(CreateAccessKeyCommand).resolves({
      AccessKey: {
        UserName: USER_NAME,
        AccessKeyId: 'EMULATORNEWKEY',
        SecretAccessKey: 'secret',
        Status: 'Active',
        CreateDate: CREATED,
      },
    });

    // Act
    const accessKey = await service.createAccessKey(USER_NAME, 'CI pipeline');

    // Assert
    expect(accessKey).toEqual({
      accessKeyId: 'EMULATORNEWKEY',
      status: 'Active',
      createDate: CREATED.toISOString(),
      userName: USER_NAME,
      secretAccessKey: 'secret',
    });
    expect(iamMock.commandCalls(TagUserCommand)[0]?.args[0].input).toEqual({
      UserName: USER_NAME,
      Tags: [{ Key: 'EMULATORNEWKEY', Value: 'CI pipeline' }],
    });
  });

  it('should remove the description tag with the key', async () => {
    // Arrange
    iamMock.on(GetUserCommand).resolves({
      User: {
        UserName: USER_NAME,
        UserId: 'AIDA1',
        Arn: 'arn',
        Path: '/',
        CreateDate: CREATED,
        Tags: [{ Key: 'EMULATOROTHERKEY', Value: 'old' }],
      },
    });

    // Act
    await service.deleteAccessKey(USER_NAME, 'EMULATOROTHERKEY');

    // Assert
    expect(iamMock.commandCalls(DeleteAccessKeyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(UntagUserCommand)[0]?.args[0].input.TagKeys).toEqual([
      'EMULATOROTHERKEY',
    ]);
  });

  it.each([
    ['deactivating', () => service.updateAccessKeyStatus('emulator', CALLER_KEY_ID, 'Inactive')],
    ['deleting', () => service.deleteAccessKey('emulator', CALLER_KEY_ID)],
  ])('should refuse %s the key Playground signs with', async (_case, action) => {
    // Act
    const result = action();

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'ProtectedCredentialsException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(iamMock.commandCalls(UpdateAccessKeyCommand)).toHaveLength(0);
    expect(iamMock.commandCalls(DeleteAccessKeyCommand)).toHaveLength(0);
  });
});

describe('createUser', () => {
  const createdUser = {
    UserName: USER_NAME,
    UserId: 'AIDA1',
    Arn: `arn:aws:iam::000000000000:user/${USER_NAME}`,
    Path: '/',
    CreateDate: CREATED,
  };

  function mockEmptyUser(userName: string) {
    iamMock.on(ListAccessKeysCommand, { UserName: userName }).resolves({ AccessKeyMetadata: [] });
    iamMock.on(ListMFADevicesCommand, { UserName: userName }).resolves({ MFADevices: [] });
    iamMock.on(ListSSHPublicKeysCommand, { UserName: userName }).resolves({ SSHPublicKeys: [] });
    iamMock
      .on(ListServiceSpecificCredentialsCommand, { UserName: userName })
      .resolves({ ServiceSpecificCredentials: [] });
    iamMock
      .on(ListSigningCertificatesCommand, { UserName: userName })
      .resolves({ Certificates: [] });
    iamMock.on(ListUserPoliciesCommand, { UserName: userName }).resolves({ PolicyNames: [] });
    iamMock
      .on(ListAttachedUserPoliciesCommand, { UserName: userName })
      .resolves({ AttachedPolicies: [] });
    iamMock.on(ListGroupsForUserCommand, { UserName: userName }).resolves({ Groups: [] });
  }

  it('should copy the groups, managed and inline policies of another user', async () => {
    // Arrange
    iamMock.on(CreateUserCommand).resolves({ User: createdUser });
    mockEmptyUser(USER_NAME);
    iamMock.on(ListGroupsForUserCommand, { UserName: 'template' }).resolves({
      Groups: [
        { GroupName: 'readers', GroupId: 'AGPA1', Arn: 'arn', Path: '/', CreateDate: CREATED },
      ],
    });
    iamMock.on(ListPoliciesCommand).resolves({ Policies: [] });
    iamMock.on(ListAttachedUserPoliciesCommand, { UserName: 'template' }).resolves({
      AttachedPolicies: [{ PolicyName: 'orders', PolicyArn: POLICY_ARN }],
    });
    iamMock
      .on(ListUserPoliciesCommand, { UserName: 'template' })
      .resolves({ PolicyNames: ['logs'] });
    iamMock.on(GetUserPolicyCommand).resolves({
      UserName: 'template',
      PolicyName: 'logs',
      PolicyDocument: encodeURIComponent('{"Version":"2012-10-17"}'),
    });
    iamMock.on(AddUserToGroupCommand).resolves({});
    iamMock.on(AttachUserPolicyCommand).resolves({});
    iamMock.on(PutUserPolicyCommand).resolves({});

    // Act
    await service.createUser({ userName: USER_NAME, copyPermissionsFrom: 'template' });

    // Assert
    expect(iamMock.commandCalls(AddUserToGroupCommand)[0]?.args[0].input).toEqual({
      GroupName: 'readers',
      UserName: USER_NAME,
    });
    expect(iamMock.commandCalls(AttachUserPolicyCommand)[0]?.args[0].input).toEqual({
      UserName: USER_NAME,
      PolicyArn: POLICY_ARN,
    });
    expect(iamMock.commandCalls(PutUserPolicyCommand)[0]?.args[0].input).toEqual({
      UserName: USER_NAME,
      PolicyName: 'logs',
      PolicyDocument: '{"Version":"2012-10-17"}',
    });
  });

  it('should delete the new user without an unhandled rejection when the user to copy is missing', async () => {
    // Arrange
    const POLICY_LIST_DELAY_MS = 20;
    const unhandled: unknown[] = [];
    const recordUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', recordUnhandled);
    iamMock.on(CreateUserCommand).resolves({ User: createdUser });
    iamMock.on(DeleteUserCommand).resolves({});
    mockEmptyUser(USER_NAME);
    iamMock
      .on(ListGroupsForUserCommand, { UserName: 'missing' })
      .rejects(iamError('NoSuchEntityException', 404));
    iamMock
      .on(ListAttachedUserPoliciesCommand, { UserName: 'missing' })
      .rejects(iamError('NoSuchEntityException', 404));
    iamMock
      .on(ListUserPoliciesCommand, { UserName: 'missing' })
      .rejects(iamError('NoSuchEntityException', 404));
    iamMock
      .on(ListPoliciesCommand)
      .callsFake(
        () =>
          new Promise((resolve) =>
            setTimeout(() => resolve({ Policies: [] }), POLICY_LIST_DELAY_MS),
          ),
      );

    // Act
    const result = service.createUser({ userName: USER_NAME, copyPermissionsFrom: 'missing' });

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'NoSuchEntityException' });
    await new Promise((resolve) => setTimeout(resolve, POLICY_LIST_DELAY_MS));
    process.off('unhandledRejection', recordUnhandled);
    expect(unhandled).toEqual([]);
    expect(iamMock.commandCalls(DeleteUserCommand)).toHaveLength(1);
  });

  it('should delete the new user again when its console password is refused', async () => {
    // Arrange
    iamMock.on(CreateUserCommand).resolves({ User: createdUser });
    mockEmptyUser(USER_NAME);
    iamMock
      .on(GetLoginProfileCommand)
      .rejects(Object.assign(new Error('No login profile'), { name: 'NoSuchEntityException' }));
    iamMock.on(GetUserCommand).resolves({ User: createdUser });
    iamMock.on(DeleteLoginProfileCommand).resolves({});
    iamMock.on(CreateLoginProfileCommand).rejects(
      Object.assign(new Error('Password should have a minimum length of 12'), {
        name: 'PasswordPolicyViolationException',
      }),
    );
    iamMock.on(DeleteUserCommand).resolves({});

    // Act
    const creation = service.createUser({
      userName: USER_NAME,
      consoleAccess: { passwordType: 'custom', password: 'short', passwordResetRequired: false },
    });

    // Assert
    await expect(creation).rejects.toThrow('Password should have a minimum length of 12');
    expect(iamMock.commandCalls(DeleteUserCommand)[0]?.args[0].input).toEqual({
      UserName: USER_NAME,
    });
  });
});

describe('deleteUser', () => {
  it('should remove credentials, memberships and policies before deleting the user', async () => {
    // Arrange
    const mfaSerial = `arn:aws:iam::000000000000:mfa/${USER_NAME}-phone`;
    iamMock.on(DeleteLoginProfileCommand).resolves({});
    iamMock.on(ListMFADevicesCommand).resolves({
      MFADevices: [{ SerialNumber: mfaSerial, UserName: USER_NAME, EnableDate: CREATED }],
    });
    iamMock.on(ListSSHPublicKeysCommand).resolves({
      SSHPublicKeys: [
        { SSHPublicKeyId: 'APKA1', Status: 'Active', UserName: USER_NAME, UploadDate: CREATED },
      ],
    });
    iamMock.on(ListServiceSpecificCredentialsCommand).resolves({ ServiceSpecificCredentials: [] });
    iamMock
      .on(ListServiceSpecificCredentialsCommand, { ServiceName: 'codecommit.amazonaws.com' })
      .resolves({
        ServiceSpecificCredentials: [
          {
            ServiceSpecificCredentialId: 'ACCA1',
            UserName: USER_NAME,
            Status: 'Active',
            CreateDate: CREATED,
            ServiceName: 'codecommit.amazonaws.com',
          },
        ],
      });
    iamMock.on(ListSigningCertificatesCommand).resolves({
      Certificates: [
        { CertificateId: 'CERT1', Status: 'Active', UserName: USER_NAME, CertificateBody: 'pem' },
      ],
    });
    iamMock.on(ListAccessKeysCommand).resolves({
      AccessKeyMetadata: [{ AccessKeyId: 'EMULATORUSERKEY', Status: 'Active' }],
    });
    iamMock.on(ListGroupsForUserCommand).resolves({
      Groups: [
        { GroupName: 'readers', GroupId: 'AGPA1', Arn: 'arn', Path: '/', CreateDate: CREATED },
      ],
    });
    iamMock.on(ListAttachedUserPoliciesCommand).resolves({
      AttachedPolicies: [{ PolicyName: 'orders', PolicyArn: POLICY_ARN }],
    });
    iamMock.on(ListUserPoliciesCommand).resolves({ PolicyNames: [] });

    // Act
    await service.deleteUser(USER_NAME);

    // Assert
    expect(iamMock.commandCalls(DeleteAccessKeyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(RemoveUserFromGroupCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DetachUserPolicyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteLoginProfileCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeactivateMFADeviceCommand)[0]?.args[0].input).toEqual({
      UserName: USER_NAME,
      SerialNumber: mfaSerial,
    });
    expect(iamMock.commandCalls(DeleteVirtualMFADeviceCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteSSHPublicKeyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteServiceSpecificCredentialCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteSigningCertificateCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteUserCommand)).toHaveLength(1);
  });

  it('should refuse to delete the user that owns the key Playground signs with', async () => {
    // Arrange
    iamMock.on(ListAccessKeysCommand).resolves({
      AccessKeyMetadata: [{ AccessKeyId: CALLER_KEY_ID, Status: 'Active' }],
    });

    // Act
    const result = service.deleteUser(SIGNING_USER_NAME);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'ProtectedIdentityException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(iamMock.commandCalls(DeleteAccessKeyCommand)).toHaveLength(0);
    expect(iamMock.commandCalls(DeleteUserCommand)).toHaveLength(0);
  });
});
