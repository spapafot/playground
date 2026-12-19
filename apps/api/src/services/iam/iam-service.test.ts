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
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIamService } from './iam-service.js';

const CALLER_KEY_ID = 'EMULATORCALLERKEY';
const ROLE_NAME = 'lambda-role';
const USER_NAME = 'developer';
const POLICY_ARN = 'arn:aws:iam::000000000000:policy/orders';
const AWS_POLICY_ARN = 'arn:aws:iam::aws:policy/ReadOnlyAccess';
const CREATED = new Date('2026-11-14T10:00:00.000Z');

const iamMock = mockClient(IAMClient);
const service = createIamService(
  () =>
    new IAMClient({
      region: 'us-east-1',
      credentials: { accessKeyId: CALLER_KEY_ID, secretAccessKey: 'secret' },
    }),
);

beforeEach(() => {
  iamMock.reset();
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

describe('deleteRole', () => {
  it('should detach, delete inline policies and leave instance profiles before deleting', async () => {
    // Arrange
    iamMock.on(ListAttachedRolePoliciesCommand).resolves({
      AttachedPolicies: [{ PolicyName: 'orders', PolicyArn: POLICY_ARN }],
    });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['inline'] });
    iamMock.on(ListInstanceProfilesForRoleCommand).resolves({
      InstanceProfiles: [
        {
          InstanceProfileName: 'profile',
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

describe('deleteUser', () => {
  it('should remove keys, memberships and policies before deleting the user', async () => {
    // Arrange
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
    expect(iamMock.commandCalls(DeleteUserCommand)).toHaveLength(1);
  });

  it('should refuse to delete the user that owns the key Playground signs with', async () => {
    // Arrange
    iamMock.on(ListAccessKeysCommand).resolves({
      AccessKeyMetadata: [{ AccessKeyId: CALLER_KEY_ID, Status: 'Active' }],
    });

    // Act
    const result = service.deleteUser('emulator');

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'ProtectedCredentialsException' });
    expect(iamMock.commandCalls(DeleteAccessKeyCommand)).toHaveLength(0);
    expect(iamMock.commandCalls(DeleteUserCommand)).toHaveLength(0);
  });
});
