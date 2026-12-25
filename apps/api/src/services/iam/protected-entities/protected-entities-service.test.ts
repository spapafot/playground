import {
  AddUserToGroupCommand,
  AttachGroupPolicyCommand,
  AttachRolePolicyCommand,
  AttachUserPolicyCommand,
  CreateGroupCommand,
  CreatePolicyVersionCommand,
  DeleteGroupCommand,
  GetRoleCommand,
  GetUserCommand,
  IAMClient,
  ListAttachedGroupPoliciesCommand,
  ListAttachedUserPoliciesCommand,
  ListGroupsForUserCommand,
  PutUserPermissionsBoundaryCommand,
  PutUserPolicyCommand,
} from '@aws-sdk/client-iam';
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIamService } from '../iam-service.js';
import { callRoute, createTestIamContext, withApiErrors } from '../iam-test-context.js';
import { createPermissionsBoundaryRoutes } from '../permissions-boundaries/routes.js';
import {
  createProtectedEntities,
  getSigningUserName,
  userNameFromArn,
} from './protected-entities-service.js';

const iamMock = mockClient(IAMClient);
const stsMock = mockClient(STSClient);
const SIGNING_USER = 'emulator';
const ADMINS_GROUP = 'admins';
const USER_POLICY_ARN = 'arn:aws:iam::000000000000:policy/playground-access';
const GROUP_POLICY_ARN = 'arn:aws:iam::000000000000:policy/admins-access';
const BOUNDARY_ARN = 'arn:aws:iam::000000000000:policy/playground-boundary';
const AWS_POLICY_ARN = 'arn:aws:iam::aws:policy/AdministratorAccess';
const NEW_VERSION = { document: '{}', setAsDefault: true };
const CREATED = new Date('2026-12-20T00:00:00Z');
const iam = new IAMClient({ region: 'us-east-1' });
const sts = new STSClient({ region: 'us-east-1' });
const clients = { iam: () => iam, sts: () => sts };

beforeEach(() => {
  iamMock.reset();
  stsMock.reset();
  stsMock
    .on(GetCallerIdentityCommand)
    .resolves({ Arn: `arn:aws:iam::000000000000:user/${SIGNING_USER}` });
  iamMock.on(ListGroupsForUserCommand, { UserName: SIGNING_USER }).resolves({
    Groups: [
      {
        GroupName: ADMINS_GROUP,
        GroupId: 'AGPA1',
        Arn: 'arn:group',
        Path: '/',
        CreateDate: CREATED,
      },
    ],
  });
  iamMock.on(ListAttachedUserPoliciesCommand, { UserName: SIGNING_USER }).resolves({
    AttachedPolicies: [
      { PolicyName: 'AdministratorAccess', PolicyArn: AWS_POLICY_ARN },
      { PolicyName: 'playground-access', PolicyArn: USER_POLICY_ARN },
    ],
  });
  iamMock.on(ListAttachedGroupPoliciesCommand, { GroupName: ADMINS_GROUP }).resolves({
    AttachedPolicies: [{ PolicyName: 'admins-access', PolicyArn: GROUP_POLICY_ARN }],
  });
  iamMock.on(GetUserCommand, { UserName: SIGNING_USER }).resolves({
    User: {
      UserName: SIGNING_USER,
      UserId: 'AIDA1',
      Arn: `arn:aws:iam::000000000000:user/${SIGNING_USER}`,
      Path: '/',
      CreateDate: CREATED,
      PermissionsBoundary: {
        PermissionsBoundaryType: 'PermissionsBoundaryPolicy',
        PermissionsBoundaryArn: BOUNDARY_ARN,
      },
    },
  });
});

describe('protected entities', () => {
  it('should list the signing user, its groups and the customer managed policies that apply to it', async () => {
    // Act
    const protectedEntities = await createProtectedEntities(clients).getProtectedEntities();

    // Assert
    expect(protectedEntities).toEqual({
      userName: SIGNING_USER,
      groupNames: [ADMINS_GROUP],
      policyArns: [USER_POLICY_ARN, GROUP_POLICY_ARN, BOUNDARY_ARN],
    });
  });

  it('should look the signing identity up once per STS client', async () => {
    // Arrange
    const sessionSts = new STSClient({ region: 'us-east-1' });

    // Act
    await getSigningUserName(() => sessionSts);
    await getSigningUserName(() => sessionSts);

    // Assert
    expect(stsMock.commandCalls(GetCallerIdentityCommand)).toHaveLength(1);
  });

  it('should protect nothing when Playground signs as a role', () => {
    // Act
    const userName = userNameFromArn('arn:aws:sts::000000000000:assumed-role/app/session');

    // Assert
    expect(userName).toBeNull();
  });

  describe('when the IAM service changes permissions', () => {
    const service = createIamService(clients.iam, clients.sts);

    it.each([
      [
        'attach a policy to the signing user',
        () => service.attachPolicies('user', SIGNING_USER, [AWS_POLICY_ARN]),
        () => iamMock.commandCalls(AttachUserPolicyCommand).length,
      ],
      [
        'put an inline policy on the signing user',
        () => service.putInlinePolicy('user', SIGNING_USER, 'deny', '{}'),
        () => iamMock.commandCalls(PutUserPolicyCommand).length,
      ],
      [
        'attach a policy to its group',
        () => service.attachPolicies('group', ADMINS_GROUP, [AWS_POLICY_ARN]),
        () => iamMock.commandCalls(AttachGroupPolicyCommand).length,
      ],
      [
        'delete its group',
        () => service.deleteGroup(ADMINS_GROUP),
        () => iamMock.commandCalls(DeleteGroupCommand).length,
      ],
      [
        'create a group with it as a member',
        () => service.createGroup({ groupName: 'deny-all', userNames: [SIGNING_USER] }),
        () => iamMock.commandCalls(CreateGroupCommand).length,
      ],
      [
        'add it to a group',
        () => service.addUsersToGroup('deny-all', [SIGNING_USER]),
        () => iamMock.commandCalls(AddUserToGroupCommand).length,
      ],
      [
        'change a policy attached to its group',
        () => service.createPolicyVersion(GROUP_POLICY_ARN, NEW_VERSION),
        () => iamMock.commandCalls(CreatePolicyVersionCommand).length,
      ],
      [
        'change its boundary policy',
        () => service.createPolicyVersion(BOUNDARY_ARN, NEW_VERSION),
        () => iamMock.commandCalls(CreatePolicyVersionCommand).length,
      ],
    ])('should refuse to %s with 409', async (_label, change, sentCount) => {
      // Act
      const result = change();

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'ProtectedIdentityException',
        $metadata: { httpStatusCode: 409 },
      });
      expect(sentCount()).toBe(0);
    });

    it('should refuse to change a service-linked role with AWS reason', async () => {
      // Arrange
      iamMock.on(GetRoleCommand, { RoleName: 'AWSServiceRoleForSupport' }).resolves({
        Role: {
          RoleName: 'AWSServiceRoleForSupport',
          Path: '/aws-service-role/support.amazonaws.com/',
          RoleId: 'AROA1',
          Arn: 'arn:role',
          CreateDate: CREATED,
        },
      });

      // Act
      const result = service.attachPolicies('role', 'AWSServiceRoleForSupport', [AWS_POLICY_ARN]);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'UnmodifiableEntityException',
        message:
          "Cannot perform the operation on the protected role 'AWSServiceRoleForSupport' - this role is only modifiable by AWS",
      });
      expect(iamMock.commandCalls(AttachRolePolicyCommand)).toHaveLength(0);
    });

    it('should let other users be changed', async () => {
      // Arrange
      iamMock.on(AttachUserPolicyCommand).resolves({});
      iamMock
        .on(ListAttachedUserPoliciesCommand, { UserName: 'developer' })
        .resolves({ AttachedPolicies: [] });

      // Act
      await service.attachPolicies('user', 'developer', [AWS_POLICY_ARN]);

      // Assert
      expect(iamMock.commandCalls(AttachUserPolicyCommand)).toHaveLength(1);
    });
  });

  it('should refuse a permissions boundary on the signing user through the route', async () => {
    // Act
    const response = await callRoute(
      withApiErrors(createPermissionsBoundaryRoutes({ ...createTestIamContext(), ...clients })),
      `/users/${SIGNING_USER}/permissions-boundary`,
      'PUT',
      { policyArn: AWS_POLICY_ARN },
    );

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'ProtectedIdentityException',
        message: "Playground signs its requests as this user, so it can't change its permissions.",
      },
    });
    expect(iamMock.commandCalls(PutUserPermissionsBoundaryCommand)).toHaveLength(0);
  });
});
