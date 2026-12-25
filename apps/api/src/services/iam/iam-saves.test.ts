import {
  AddUserToGroupCommand,
  AttachGroupPolicyCommand,
  AttachRolePolicyCommand,
  CreateGroupCommand,
  CreatePolicyVersionCommand,
  DeleteGroupCommand,
  DetachRolePolicyCommand,
  GetGroupCommand,
  GetPolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListAttachedGroupPoliciesCommand,
  ListAttachedRolePoliciesCommand,
  ListAttachedUserPoliciesCommand,
  ListGroupPoliciesCommand,
  ListGroupsForUserCommand,
  ListRolePoliciesCommand,
  ListUserPoliciesCommand,
  PutGroupPolicyCommand,
  PutRolePolicyCommand,
  PutUserPolicyCommand,
  RemoveUserFromGroupCommand,
  type Role,
  TagRoleCommand,
  UntagRoleCommand,
  UpdateAssumeRolePolicyCommand,
  UpdateRoleCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIamService } from './iam-service.js';
import {
  callRoute,
  createTestIamContext,
  iamError,
  mockSigningIdentity,
  withApiErrors,
} from './iam-test-context.js';
import { createIamRoutes } from './routes.js';

const SIGNING_USER = 'emulator';
const ROLE_NAME = 'orders-role';
const POLICY_ARN = 'arn:aws:iam::000000000000:policy/orders';
const OTHER_POLICY_ARN = 'arn:aws:iam::000000000000:policy/stock';
const CREATED = new Date('2026-12-01T10:00:00Z');

const iamMock = mockClient(IAMClient);

function save(path: string, method: string, body: unknown) {
  const context = createTestIamContext();
  const routes = createIamRoutes(createIamService(context.iam, context.sts), context);
  return callRoute(withApiErrors(routes), path, method, body);
}

function trustPolicy(service: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Principal: { Service: service }, Action: 'sts:AssumeRole' }],
  });
}

function mockRole(changes: Partial<Role> = {}): void {
  iamMock.on(GetRoleCommand).resolves({
    Role: {
      RoleName: ROLE_NAME,
      RoleId: 'AROA1',
      Arn: `arn:aws:iam::000000000000:role/${ROLE_NAME}`,
      Path: '/',
      CreateDate: CREATED,
      ...changes,
    },
  });
}

beforeEach(() => {
  iamMock.reset();
  mockSigningIdentity(SIGNING_USER);
  iamMock.on(ListGroupsForUserCommand).resolves({ Groups: [] });
  iamMock.on(ListAttachedUserPoliciesCommand).resolves({ AttachedPolicies: [] });
});

describe('IAM saves', () => {
  describe('role summary', () => {
    it('should send the session duration as it is now when only the description changed', async () => {
      // Arrange: somebody else made the sessions longer
      mockRole({ Description: 'Before', MaxSessionDuration: 7200 });
      iamMock.on(UpdateRoleCommand).resolves({});

      // Act
      const response = await save(`/roles/${ROLE_NAME}`, 'PATCH', {
        description: '',
        maxSessionDuration: 3600,
        loaded: { description: 'Before', maxSessionDuration: 3600 },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(UpdateRoleCommand)[0]?.args[0].input).toEqual({
        RoleName: ROLE_NAME,
        Description: '',
        MaxSessionDuration: 7200,
      });
    });

    it('should not reset the session duration that a request leaves out', async () => {
      mockRole({ Description: 'Before', MaxSessionDuration: 7200 });
      iamMock.on(UpdateRoleCommand).resolves({});

      await save(`/roles/${ROLE_NAME}`, 'PATCH', { description: 'After' });

      expect(iamMock.commandCalls(UpdateRoleCommand)[0]?.args[0].input).toMatchObject({
        Description: 'After',
        MaxSessionDuration: 7200,
      });
    });
  });

  describe('trust policy', () => {
    const path = `/roles/${ROLE_NAME}/trust-policy`;
    const document = trustPolicy('ecs.amazonaws.com');

    it('should refuse a policy that was made from an old one', async () => {
      mockRole({ AssumeRolePolicyDocument: encodeURIComponent(trustPolicy('ec2.amazonaws.com')) });

      const response = await save(path, 'PUT', {
        document,
        loaded: trustPolicy('lambda.amazonaws.com'),
      });

      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(iamMock.commandCalls(UpdateAssumeRolePolicyCommand)).toHaveLength(0);
    });

    it('should save a policy that was made from the current one, whatever its layout', async () => {
      const current = trustPolicy('ec2.amazonaws.com');
      mockRole({ AssumeRolePolicyDocument: encodeURIComponent(current) });
      iamMock.on(UpdateAssumeRolePolicyCommand).resolves({});

      const response = await save(path, 'PUT', {
        document,
        loaded: JSON.stringify(JSON.parse(current), null, 2),
      });

      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(UpdateAssumeRolePolicyCommand)).toHaveLength(1);
    });
  });

  describe('managed policy', () => {
    it.each([
      ['refuse a version made from an old default version', 'v1', 409, 0],
      ['create a version made from the default version', 'v2', 201, 1],
    ])('should %s', async (_label, defaultVersionId, status, createdCount) => {
      // Arrange
      iamMock.on(GetPolicyCommand).resolves({
        Policy: { Arn: POLICY_ARN, PolicyName: 'orders', DefaultVersionId: 'v2' },
      });
      iamMock.on(CreatePolicyVersionCommand).resolves({ PolicyVersion: { VersionId: 'v3' } });

      // Act
      const response = await save(`/policies/${encodeURIComponent(POLICY_ARN)}/versions`, 'POST', {
        document: '{}',
        loaded: { defaultVersionId },
      });

      // Assert
      expect(response.status).toBe(status);
      expect(iamMock.commandCalls(CreatePolicyVersionCommand)).toHaveLength(createdCount);
    });
  });

  describe('new inline policy', () => {
    const principals = [
      ['roles', ListRolePoliciesCommand, PutRolePolicyCommand],
      ['users', ListUserPoliciesCommand, PutUserPolicyCommand],
      ['groups', ListGroupPoliciesCommand, PutGroupPolicyCommand],
    ] as const;

    it.each(principals)(
      'should not replace a policy of the same name (%s)',
      async (plural, ListCommand, PutCommand) => {
        // Arrange
        mockRole();
        iamMock.on(ListCommand as typeof ListRolePoliciesCommand).resolves({
          PolicyNames: ['logs'],
        });
        iamMock.on(PutCommand as typeof PutRolePolicyCommand).resolves({});
        const create = (name: string) =>
          save(`/${plural}/orders/inline-policies/${name}`, 'PUT', {
            document: '{}',
            loaded: null,
          });

        // Act
        const refused = await create('logs');
        const created = await create('metrics');

        // Assert
        expect(refused).toMatchObject({
          status: 409,
          body: { error: { code: 'EntityAlreadyExists' } },
        });
        expect(created.status).toBe(204);
        const sent = iamMock.commandCalls(PutCommand as typeof PutRolePolicyCommand);
        expect(sent.map((call) => call.args[0].input.PolicyName)).toEqual(['metrics']);
      },
    );
  });

  describe('changes of several steps', () => {
    it('should delete the new group when a user cannot be added', async () => {
      // Arrange
      iamMock.on(CreateGroupCommand).resolves({
        Group: { GroupName: 'ops', GroupId: 'AGPA1', Arn: 'arn', Path: '/', CreateDate: CREATED },
      });
      iamMock.on(GetGroupCommand).resolves({
        Group: { GroupName: 'ops', GroupId: 'AGPA1', Arn: 'arn', Path: '/', CreateDate: CREATED },
        Users: [],
      });
      iamMock.on(ListAttachedGroupPoliciesCommand).resolves({ AttachedPolicies: [] });
      iamMock.on(ListGroupPoliciesCommand).resolves({ PolicyNames: [] });
      iamMock.on(AddUserToGroupCommand).rejects(iamError('NoSuchEntityException', 404));
      iamMock.on(DeleteGroupCommand).resolves({});

      // Act
      const response = await save('/groups', 'POST', {
        groupName: 'ops',
        userNames: ['missing'],
        policyArns: [POLICY_ARN],
      });

      // Assert
      expect(response.status).toBe(404);
      expect(iamMock.commandCalls(AttachGroupPolicyCommand)).toHaveLength(0);
      expect(iamMock.commandCalls(DeleteGroupCommand)).toHaveLength(1);
    });

    it('should take out only the users that it added when a later one is refused', async () => {
      // Arrange
      const member = { UserId: 'AIDA1', Arn: 'arn', Path: '/', CreateDate: CREATED };
      iamMock.on(GetGroupCommand).resolves({
        Group: undefined,
        Users: [{ ...member, UserName: 'before' }],
      });
      iamMock.on(AddUserToGroupCommand).resolves({});
      iamMock
        .on(AddUserToGroupCommand, { UserName: 'missing' })
        .rejects(iamError('NoSuchEntityException', 404));
      iamMock.on(RemoveUserFromGroupCommand).resolves({});

      // Act
      const response = await save('/groups/ops/users', 'POST', {
        userNames: ['before', 'added', 'missing'],
      });

      // Assert
      expect(response.status).toBe(404);
      expect(
        iamMock.commandCalls(RemoveUserFromGroupCommand).map((call) => call.args[0].input),
      ).toEqual([{ GroupName: 'ops', UserName: 'added' }]);
    });

    it('should leave the new groups again when a later one is refused', async () => {
      // Arrange
      const group = { GroupId: 'AGPA1', Arn: 'arn', Path: '/', CreateDate: CREATED };
      iamMock.on(ListGroupsForUserCommand, { UserName: 'developer' }).resolves({
        Groups: [{ ...group, GroupName: 'before' }],
      });
      iamMock.on(AddUserToGroupCommand).resolves({});
      iamMock
        .on(AddUserToGroupCommand, { GroupName: 'missing' })
        .rejects(iamError('NoSuchEntityException', 404));
      iamMock.on(RemoveUserFromGroupCommand).resolves({});

      // Act
      const response = await save('/users/developer/groups', 'POST', {
        groupNames: ['before', 'added', 'missing'],
      });

      // Assert
      expect(response.status).toBe(404);
      expect(
        iamMock.commandCalls(RemoveUserFromGroupCommand).map((call) => call.args[0].input),
      ).toEqual([{ GroupName: 'added', UserName: 'developer' }]);
    });

    it('should detach the policies that it attached when a later one is refused', async () => {
      // Arrange
      const awsPolicyArn = 'arn:aws:iam::aws:policy/ReadOnlyAccess';
      mockRole();
      iamMock.on(ListAttachedRolePoliciesCommand).resolves({
        AttachedPolicies: [{ PolicyArn: POLICY_ARN, PolicyName: 'orders' }],
      });
      iamMock.on(AttachRolePolicyCommand).resolves({});
      iamMock
        .on(AttachRolePolicyCommand, { PolicyArn: awsPolicyArn })
        .rejects(iamError('LimitExceededException', 400));
      iamMock.on(DetachRolePolicyCommand).resolves({});

      // Act
      const response = await save(`/roles/${ROLE_NAME}/policies`, 'POST', {
        policyArns: [POLICY_ARN, OTHER_POLICY_ARN, awsPolicyArn],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(
        iamMock.commandCalls(DetachRolePolicyCommand).map((call) => call.args[0].input.PolicyArn),
      ).toEqual([OTHER_POLICY_ARN]);
    });
  });

  it('should save only the tags that the user changed', async () => {
    // Arrange: "elsewhere" came and "stage" changed while the dialog was open
    mockRole({
      Tags: [
        { Key: 'aws:cloudformation:stack-name', Value: 'shop' },
        { Key: 'team', Value: 'orders' },
        { Key: 'stage', Value: 'prod' },
        { Key: 'elsewhere', Value: 'yes' },
      ],
    });
    iamMock.on(UntagRoleCommand).resolves({});
    iamMock.on(TagRoleCommand).resolves({});

    // Act
    const response = await save(`/roles/${ROLE_NAME}/tags`, 'PUT', {
      tags: { stage: 'dev', cost: 'shared' },
      loaded: { 'aws:cloudformation:stack-name': 'shop', team: 'orders', stage: 'dev' },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(iamMock.commandCalls(UntagRoleCommand)[0]?.args[0].input.TagKeys).toEqual(['team']);
    expect(iamMock.commandCalls(TagRoleCommand)[0]?.args[0].input.Tags).toEqual([
      { Key: 'cost', Value: 'shared' },
    ]);
  });
});
