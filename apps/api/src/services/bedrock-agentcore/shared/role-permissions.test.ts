import {
  BedrockAgentCoreControlClient,
  GetBrowserCommand,
  GetHarnessCommand,
  ListBrowsersCommand,
  ListHarnessesCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import {
  CreateRoleCommand,
  DeleteRolePolicyCommand,
  EntityAlreadyExistsException,
  GetRoleCommand,
  GetRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
  NoSuchEntityException,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createSharedRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createSharedRoutes(createTestAgentCoreContext()));

const ROLE = {
  RoleName: 'lc-role',
  Arn: 'arn:aws:iam::000000000000:role/lc-role',
  Path: '/',
  RoleId: 'r1',
  CreateDate: new Date('2026-11-20T10:00:00Z'),
  Description: 'Created by Playground for Amazon Bedrock AgentCore',
};
const FIRST_ID = '11111111-1111-4111-8111-111111111111';
const SECOND_ID = '22222222-2222-4222-8222-222222222222';
/** What Playground named the only policy of a role before each save had one of its own. */
const FIRST_POLICY = 'AgentCoreBrowserRecordingWrite';
const RECORDINGS = 's3://lc-recordings';
const $metadata = { httpStatusCode: 404 };

/** The inline policies of the role, as IAM holds them. */
let policies: Map<string, string>;

function policyFor(action: string, ...resources: string[]): string {
  const statement = { Effect: 'Allow', Action: action, Resource: resources };
  return JSON.stringify({ Version: '2012-10-17', Statement: [statement] });
}

function resourcesFor(action: string): string[] {
  return [...policies.values()].flatMap((policy) => {
    const { Statement: statements } = JSON.parse(policy) as {
      Statement: { Action: string; Resource: string[] }[];
    };
    return statements.flatMap(({ Action, Resource }) => (Action === action ? Resource : []));
  });
}

function requestRole(permissions: object) {
  return callRoute(routes, '/service-roles', 'POST', { roleName: 'lc-role', ...permissions });
}

function takeBack(permissionId: string) {
  return callRoute(routes, `/service-roles/lc-role/permissions/${permissionId}`, 'DELETE');
}

describe('The permissions of a role that is used again', () => {
  beforeEach(() => {
    iamMock.reset();
    controlMock.reset();
    policies = new Map([
      [FIRST_POLICY, policyFor('s3:PutObject', 'arn:aws:s3:::lc-recordings/a/*')],
    ]);
    iamMock
      .on(CreateRoleCommand)
      .rejects(new EntityAlreadyExistsException({ message: 'It exists.', $metadata }));
    iamMock.on(GetRoleCommand).resolves({ Role: ROLE });
    iamMock
      .on(ListRolePoliciesCommand)
      .callsFake(() => ({ PolicyNames: [...policies.keys()], IsTruncated: false }));
    iamMock.on(GetRolePolicyCommand).callsFake(({ PolicyName }: { PolicyName: string }) => {
      const policy = policies.get(PolicyName);
      if (!policy) throw new NoSuchEntityException({ message: 'No policy.', $metadata });
      return { PolicyDocument: encodeURIComponent(policy) };
    });
    iamMock
      .on(PutRolePolicyCommand)
      .callsFake((input: { PolicyName: string; PolicyDocument: string }) => {
        policies.set(input.PolicyName, input.PolicyDocument);
        return {};
      });
    iamMock.on(DeleteRolePolicyCommand).callsFake(({ PolicyName }: { PolicyName: string }) => {
      policies.delete(PolicyName);
      return {};
    });
    controlMock.on(ListBrowsersCommand).resolves({ browserSummaries: [] });
    controlMock.on(ListHarnessesCommand).resolves({ harnesses: [] });
  });

  it('should keep the location of the first browser when a second one gets the role', async () => {
    const { status, body } = await requestRole({ recordingS3Uri: `${RECORDINGS}/b/` });
    expect(status, JSON.stringify(body)).toBe(201);
    expect(body).toMatchObject({ created: false });
    expect(resourcesFor('s3:PutObject')).toEqual([
      'arn:aws:s3:::lc-recordings/a/*',
      'arn:aws:s3:::lc-recordings/b/*',
    ]);
  });

  it('should keep the locations of two saves at the same time', async () => {
    await Promise.all(
      ['b', 'c'].map((name) => requestRole({ recordingS3Uri: `${RECORDINGS}/${name}/` })),
    );
    expect(resourcesFor('s3:PutObject').sort()).toEqual([
      'arn:aws:s3:::lc-recordings/a/*',
      'arn:aws:s3:::lc-recordings/b/*',
      'arn:aws:s3:::lc-recordings/c/*',
    ]);
  });

  it.each([`${RECORDINGS}/a/`, `${RECORDINGS}/a/deeper/`])(
    'should write nothing when the role may write to %s already',
    async (recordingS3Uri) => {
      const { status } = await requestRole({ recordingS3Uri });
      expect(status).toBe(201);
      expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(0);
    },
  );

  it('should add only the skills that the role may not read, beside the recordings', async () => {
    // Arrange
    policies.set('Skills', policyFor('s3:GetObject', 'arn:aws:s3:::lc-skills/first/*'));

    // Act
    const { status } = await requestRole({
      skillS3Uris: ['s3://lc-skills/first/', 's3://lc-skills/second', 's3://lc-more'],
    });

    // Assert
    expect(status).toBe(201);
    expect(resourcesFor('s3:GetObject')).toEqual([
      'arn:aws:s3:::lc-skills/first/*',
      'arn:aws:s3:::lc-skills/second*',
      'arn:aws:s3:::lc-more/*',
    ]);
    expect(resourcesFor('s3:ListBucket')).toEqual([
      'arn:aws:s3:::lc-skills',
      'arn:aws:s3:::lc-more',
    ]);
    expect(resourcesFor('s3:PutObject')).toEqual(['arn:aws:s3:::lc-recordings/a/*']);
  });

  it('should add only the listing of the bucket when the role may read the skill', async () => {
    // Arrange: the role was made when the emulator did not ask for the listing
    policies.set('Skills', policyFor('s3:GetObject', 'arn:aws:s3:::lc-skills/first/*'));

    // Act
    const { status } = await requestRole({
      skillS3Uris: ['s3://lc-skills/first/'],
      permissionId: FIRST_ID,
    });

    // Assert
    expect(status).toBe(201);
    expect(policies.get(`AgentCoreHarnessSkillRead-${FIRST_ID}`)).toBe(
      policyFor('s3:ListBucket', 'arn:aws:s3:::lc-skills'),
    );
  });

  it('should escape the characters of a key that IAM refuses in a policy', async () => {
    // Arrange
    const skillS3Uris = [
      's3://lc-skills/\u65e5\u672c/',
      's3://lc-skills/\u{1f600}/',
      's3://lc-skills/\u00fc/',
    ];

    // Act
    const { status } = await requestRole({ skillS3Uris, permissionId: FIRST_ID });
    await requestRole({ skillS3Uris, permissionId: SECOND_ID });

    // Assert
    expect(status).toBe(201);
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(1);
    const policy = policies.get(`AgentCoreHarnessSkillRead-${FIRST_ID}`);
    // IAM's own rule for the text of a policy
    expect(policy).toMatch(/^[\t\n\r\u0020-\u00ff]+$/);
    expect(policy).toContain('"arn:aws:s3:::lc-skills/\\u65e5\\u672c/*"');
    expect(resourcesFor('s3:GetObject')).toEqual([
      'arn:aws:s3:::lc-skills/\u65e5\u672c/*',
      'arn:aws:s3:::lc-skills/\u{1f600}/*',
      'arn:aws:s3:::lc-skills/\u00fc/*',
    ]);
  });

  it.each([
    ['cannot be read', 'not a policy'],
    [
      'has a condition',
      JSON.stringify({
        Statement: {
          Effect: 'Allow',
          Action: 's3:PutObject',
          Resource: '*',
          Condition: { Bool: { 'aws:SecureTransport': 'true' } },
        },
      }),
    ],
    ['denies', JSON.stringify({ Statement: [{ Effect: 'Deny', Action: 's3:*', Resource: '*' }] })],
  ])('should leave a policy alone that %s and add its own', async (_case, changedInIam) => {
    policies.set(FIRST_POLICY, changedInIam);
    const { status } = await requestRole({
      recordingS3Uri: `${RECORDINGS}/a/`,
      permissionId: FIRST_ID,
    });
    expect(status).toBe(201);
    expect(policies.get(FIRST_POLICY)).toBe(changedInIam);
    expect(policies.get(`${FIRST_POLICY}-${FIRST_ID}`)).toBe(
      policyFor('s3:PutObject', 'arn:aws:s3:::lc-recordings/a/*'),
    );
  });

  it('should take back only what the refused save added', async () => {
    // Arrange
    await requestRole({ recordingS3Uri: `${RECORDINGS}/b/`, permissionId: FIRST_ID });
    await requestRole({ skillS3Uris: ['s3://lc-skills/sum/'], permissionId: SECOND_ID });

    // Act
    const { status } = await takeBack(FIRST_ID);
    const again = await takeBack(FIRST_ID);

    // Assert
    expect(status).toBe(204);
    expect(again.status).toBe(204);
    expect(resourcesFor('s3:PutObject')).toEqual(['arn:aws:s3:::lc-recordings/a/*']);
    expect(resourcesFor('s3:GetObject')).toEqual(['arn:aws:s3:::lc-skills/sum/*']);
  });

  it('should keep a permission that another browser or harness relies on meanwhile', async () => {
    // Arrange: the other saves found the permission there and added none
    await requestRole({
      recordingS3Uri: `${RECORDINGS}/b/`,
      skillS3Uris: ['s3://lc-skills/sum/'],
      permissionId: FIRST_ID,
    });
    const dates = { createdAt: new Date(), lastUpdatedAt: new Date(), updatedAt: new Date() };
    const browser = {
      ...dates,
      browserId: 'other-1',
      browserArn: 'arn:aws:bedrock-agentcore:us-east-1:000000000000:browser-custom/other-1',
      name: 'other',
      status: 'READY',
      executionRoleArn: ROLE.Arn,
      recording: { enabled: true, s3Location: { bucket: 'lc-recordings', prefix: 'b/' } },
      networkConfiguration: { networkMode: 'PUBLIC' },
    } as const;
    controlMock.on(ListBrowsersCommand).resolves({ browserSummaries: [browser] });
    controlMock.on(GetBrowserCommand).resolves(browser);
    const harness = {
      ...dates,
      harnessId: 'other-1',
      harnessName: 'other',
      arn: 'arn:aws:bedrock-agentcore:us-east-1:000000000000:harness/other-1',
      status: 'READY',
      executionRoleArn: ROLE.Arn,
      skills: [{ s3: { uri: 's3://lc-skills/sum/' } }],
    };
    controlMock.on(ListHarnessesCommand).resolves({ harnesses: [harness] } as never);
    controlMock.on(GetHarnessCommand).resolves({ harness } as never);
    expect((await callRoute(routes, '/service-roles/lc-role/usage')).body).toEqual({ inUse: true });
    expect((await callRoute(routes, '/service-roles/lc-rol/usage')).body).toEqual({ inUse: false });

    // Act
    const { status, body } = await takeBack(FIRST_ID);

    // Assert
    expect(status, JSON.stringify(body)).toBe(204);
    expect(resourcesFor('s3:PutObject')).toContain('arn:aws:s3:::lc-recordings/b/*');
    expect(resourcesFor('s3:GetObject')).toEqual(['arn:aws:s3:::lc-skills/sum/*']);
  });

  it('should keep only the listing when another harness reads the same bucket', async () => {
    // Arrange: the other save found the listing there and added its own folder
    await requestRole({ skillS3Uris: ['s3://lc-skills/sum/'], permissionId: FIRST_ID });
    await requestRole({ skillS3Uris: ['s3://lc-skills/other/'], permissionId: SECOND_ID });
    const harness = {
      harnessId: 'other-1',
      harnessName: 'other',
      arn: 'arn:aws:bedrock-agentcore:us-east-1:000000000000:harness/other-1',
      status: 'READY',
      executionRoleArn: ROLE.Arn,
      createdAt: new Date(),
      updatedAt: new Date(),
      skills: [{ s3: { uri: 's3://lc-skills/other/' } }],
    };
    controlMock.on(ListHarnessesCommand).resolves({ harnesses: [harness] } as never);
    controlMock.on(GetHarnessCommand).resolves({ harness } as never);

    // Act
    const { status, body } = await takeBack(FIRST_ID);

    // Assert
    expect(status, JSON.stringify(body)).toBe(204);
    expect(resourcesFor('s3:GetObject')).toEqual(['arn:aws:s3:::lc-skills/other/*']);
    expect(resourcesFor('s3:ListBucket')).toEqual(['arn:aws:s3:::lc-skills']);
  });

  it.each([
    ['every bucket', { skillS3Uris: ['s3://*/'] }],
    ['a wildcard in the key', { skillS3Uris: ['s3://lc-skills/a*/'] }],
    ['a policy variable', { recordingS3Uri: 's3://lc-recordings/${aws:username}/' }],
    ['an ARN', { skillS3Uris: ['arn:aws:s3:::lc-skills/*'] }],
  ])('should refuse %s', async (_case, permissions) => {
    const { status } = await requestRole(permissions);
    expect(status).toBe(400);
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(0);
  });
});
