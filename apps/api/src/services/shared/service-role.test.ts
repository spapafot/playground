import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  ListRolesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  type CreateServiceRoleInput,
  createServiceRole,
  deletePlaygroundServiceRole,
  ensureServiceRole,
  listServiceRoles,
  readServicePrincipals,
} from './service-role.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/SNSFailureFeedback';
const input: CreateServiceRoleInput = {
  roleName: 'SNSFailureFeedback',
  servicePrincipal: 'sns.amazonaws.com',
  description: 'For delivery logs',
  policyName: 'write-logs',
  statements: [{ Effect: 'Allow', Action: ['logs:PutLogEvents'], Resource: '*' }],
};

const iamMock = mockClient(IAMClient);
const iam = new IAMClient({ region: 'us-east-1' });

function role(servicePrincipal: string) {
  return {
    RoleName: input.roleName,
    Arn: ROLE_ARN,
    Path: '/',
    RoleId: 'AROA',
    CreateDate: new Date('2026-12-08T09:00:00.000Z'),
    AssumeRolePolicyDocument: encodeURIComponent(
      JSON.stringify({ Statement: [{ Principal: { Service: servicePrincipal } }] }),
    ),
  };
}

function noSuchEntityError(): Error {
  return Object.assign(new Error('The role cannot be found.'), { name: 'NoSuchEntityException' });
}

describe('service roles', () => {
  beforeEach(() => {
    iamMock.reset();
  });

  it.each([
    ['a missing policy', undefined, []],
    ['a policy that is not JSON', 'not json', []],
    ['an account principal', '{"Statement":{"Principal":{"AWS":"*"}}}', []],
    [
      'a list of services',
      '{"Statement":[{"Principal":{"Service":["a.aws","b.aws"]}}]}',
      ['a.aws', 'b.aws'],
    ],
  ])('should read the trusted services of %s', (_case, policy, expected) => {
    expect(readServicePrincipals(policy)).toEqual(expected);
  });

  it('should list the roles of every page with the services they trust', async () => {
    // Arrange
    iamMock
      .on(ListRolesCommand)
      .resolvesOnce({ Roles: [role('sns.amazonaws.com')], IsTruncated: true, Marker: 'next' })
      .resolvesOnce({ Roles: [role('events.amazonaws.com')] });

    // Act
    const roles = await listServiceRoles(iam);

    // Assert
    expect(roles.map((listed) => listed.servicePrincipals)).toEqual([
      ['sns.amazonaws.com'],
      ['events.amazonaws.com'],
    ]);
  });

  it('should create a role that trusts the service and carries the permissions', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: role('sns.amazonaws.com') });
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    const created = await createServiceRole(iam, input);

    // Assert
    expect(created).toEqual({
      name: input.roleName,
      arn: ROLE_ARN,
      servicePrincipals: ['sns.amazonaws.com'],
      createdAt: '2026-12-08T09:00:00.000Z',
    });
    const createInput = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(JSON.parse(createInput?.AssumeRolePolicyDocument ?? '').Statement).toEqual([
      {
        Effect: 'Allow',
        Principal: { Service: 'sns.amazonaws.com' },
        Action: 'sts:AssumeRole',
      },
    ]);
    const policyInput = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(JSON.parse(policyInput?.PolicyDocument ?? '').Statement).toEqual(input.statements);
  });

  it('should delete the new role again when IAM refuses its permissions', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: role('sns.amazonaws.com') });
    iamMock.on(PutRolePolicyCommand).rejects(new Error('Resource x must be in ARN format'));
    iamMock.on(DeleteRoleCommand).resolves({});

    // Act and Assert
    await expect(createServiceRole(iam, input)).rejects.toThrow(
      /^Resource x must be in ARN format$/,
    );
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input.RoleName).toBe(input.roleName);
  });

  it('should keep a role that existed before when IAM refuses the name', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).rejects(new Error('Role with that name already exists.'));

    // Act and Assert
    await expect(createServiceRole(iam, input)).rejects.toThrow('already exists');
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
  });

  it('should use a role that exists already instead of creating it', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).resolves({ Role: role('sns.amazonaws.com') });

    // Act
    const ensured = await ensureServiceRole(iam, input);

    // Assert
    expect(ensured.arn).toBe(ROLE_ARN);
    expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
  });

  it('should create the role when none exists', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).rejects(noSuchEntityError());
    iamMock.on(CreateRoleCommand).resolves({ Role: role('sns.amazonaws.com') });
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    const ensured = await ensureServiceRole(iam, input);

    // Assert
    expect(ensured.arn).toBe(ROLE_ARN);
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(1);
  });

  it('should delete a role it made, with its inline policies', async () => {
    // Arrange
    iamMock
      .on(GetRoleCommand)
      .resolves({ Role: { ...role('sns.amazonaws.com'), Description: input.description } });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['write-logs'] });
    iamMock.on(DeleteRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});

    // Act
    await deletePlaygroundServiceRole(iam, input.roleName, input.description);

    // Assert
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)[0]?.args[0].input.PolicyName).toBe(
      'write-logs',
    );
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input.RoleName).toBe(input.roleName);
  });

  it.each([{ description: 'Made by hand' }, { description: undefined }])(
    'should keep a role with another description ($description)',
    async ({ description }) => {
      // Arrange
      iamMock
        .on(GetRoleCommand)
        .resolves({ Role: { ...role('sns.amazonaws.com'), Description: description } });

      // Act
      const deleting = deletePlaygroundServiceRole(iam, input.roleName, input.description);

      // Assert
      await expect(deleting).rejects.toThrow(/wasn't made by Playground/);
      expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
    },
  );
});
