import {
  BedrockAgentCoreControlClient,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { DescribeImagesCommand, DescribeRepositoriesCommand, ECRClient } from '@aws-sdk/client-ecr';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  EntityAlreadyExistsException,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  MalformedPolicyDocumentException,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createSharedRoutes } from './routes.js';

const ecrMock = mockClient(ECRClient);
const iamMock = mockClient(IAMClient);
const controlMock = mockClient(BedrockAgentCoreControlClient);
const GATEWAY_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:gateway/orders-abcdefghij';
const PLAYGROUND_ROLE = {
  RoleName: 'lc-role',
  Arn: 'arn:aws:iam::000000000000:role/lc-role',
  Path: '/',
  RoleId: 'r1',
  CreateDate: new Date('2026-11-20T10:00:00Z'),
  Description: 'Created by Playground for Amazon Bedrock AgentCore',
};
const routes = withApiErrors(createSharedRoutes(createTestAgentCoreContext()));

beforeEach(() => {
  ecrMock.reset();
  iamMock.reset();
  controlMock.reset();
});

describe('AgentCore shared routes', () => {
  describe('GET /container-images', () => {
    it('should list one container URI per image tag', async () => {
      // Arrange
      ecrMock.on(DescribeRepositoriesCommand).resolves({
        repositories: [
          {
            repositoryName: 'agent',
            repositoryUri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/agent',
          },
        ],
      });
      ecrMock.on(DescribeImagesCommand).resolves({
        imageDetails: [
          { imageTags: ['v1', 'latest'], imagePushedAt: new Date('2026-11-20T10:00:00Z') },
          { imageTags: [] },
        ],
      });

      // Act
      const response = await callRoute(routes, '/container-images');

      // Assert
      expect(response.body).toEqual({
        images: [
          {
            repositoryName: 'agent',
            tag: 'v1',
            uri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/agent:v1',
            pushedAt: '2026-11-20T10:00:00.000Z',
          },
          {
            repositoryName: 'agent',
            tag: 'latest',
            uri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/agent:latest',
            pushedAt: '2026-11-20T10:00:00.000Z',
          },
        ],
      });
    });

    it('should build the Amazon ECR URI from the ARN when the emulator reports its registry listener', async () => {
      // Arrange: release 1.0.1111 reports repositoryUri on the registry's own port
      ecrMock.on(DescribeRepositoriesCommand).resolves({
        repositories: [
          {
            repositoryName: 'team/agent',
            repositoryArn: 'arn:aws:ecr:us-east-1:000000000000:repository/team/agent',
            repositoryUri: '127.0.0.1:9301/team/agent',
          },
        ],
      });
      ecrMock.on(DescribeImagesCommand).resolves({ imageDetails: [{ imageTags: ['v1'] }] });

      // Act
      const response = await callRoute(routes, '/container-images');

      // Assert
      expect(response.body).toEqual({
        images: [
          {
            repositoryName: 'team/agent',
            tag: 'v1',
            uri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/team/agent:v1',
            pushedAt: null,
          },
        ],
      });
    });
  });

  describe('POST /service-roles', () => {
    it('should create a role that AgentCore can assume and answer 201', async () => {
      // Arrange
      iamMock.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'lc-role',
          Arn: 'arn:aws:iam::000000000000:role/lc-role',
          Path: '/',
          RoleId: 'r1',
          CreateDate: new Date('2026-11-20T10:00:00Z'),
        },
      });

      // Act
      const response = await callRoute(routes, '/service-roles', 'POST', { roleName: 'lc-role' });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ role: { name: 'lc-role' }, created: true });
      const input = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
      expect(JSON.parse(input?.AssumeRolePolicyDocument ?? '{}')).toMatchObject({
        Statement: [{ Principal: { Service: 'bedrock-agentcore.amazonaws.com' } }],
      });
      expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(0);
    });

    it('should delete the new role again when its policy is refused', async () => {
      // Arrange
      iamMock.on(CreateRoleCommand).resolves({});
      iamMock.on(PutRolePolicyCommand).rejects(
        new MalformedPolicyDocumentException({
          message: 'Bad',
          $metadata: { httpStatusCode: 400 },
        }),
      );
      iamMock.on(DeleteRoleCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/service-roles', 'POST', {
        roleName: 'lc-role',
        recordingS3Uri: 's3://lc-recordings/browser/',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
        RoleName: 'lc-role',
      });
    });

    it('should let a new browser role write its recordings under the S3 location', async () => {
      // Arrange
      iamMock.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'lc-role',
          Arn: 'arn:aws:iam::000000000000:role/lc-role',
          Path: '/',
          RoleId: 'r1',
          CreateDate: new Date('2026-11-20T10:00:00Z'),
        },
      });
      iamMock.on(PutRolePolicyCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/service-roles', 'POST', {
        roleName: 'lc-role',
        recordingS3Uri: 's3://lc-recordings/sessions/',
      });

      // Assert
      expect(response.status).toBe(201);
      const input = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
      expect(input).toMatchObject({
        RoleName: 'lc-role',
        PolicyName: expect.stringMatching(/^AgentCoreBrowserRecordingWrite-[0-9a-f-]{36}$/),
      });
      expect(JSON.parse(input?.PolicyDocument ?? '{}')).toEqual({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: 's3:PutObject',
            Resource: ['arn:aws:s3:::lc-recordings/sessions/*'],
          },
        ],
      });
    });

    it('should let a new harness role read its skills and nothing else', async () => {
      iamMock.on(CreateRoleCommand).resolves({ Role: PLAYGROUND_ROLE });
      iamMock.on(PutRolePolicyCommand).resolves({});
      const response = await callRoute(routes, '/service-roles', 'POST', {
        roleName: 'lc-role',
        skillS3Uris: ['s3://lc-skills/sum/', 's3://lc-skills/sum/'],
      });
      expect(response.status).toBe(201);
      const inputs = iamMock.commandCalls(PutRolePolicyCommand).map(({ args }) => args[0].input);
      expect(inputs).toHaveLength(1);
      expect(inputs[0]?.PolicyName).toMatch(/^AgentCoreHarnessSkillRead-/);
      expect(JSON.parse(inputs[0]?.PolicyDocument ?? '{}')).toMatchObject({
        Statement: [
          {
            Effect: 'Allow',
            Action: 's3:GetObject',
            Resource: ['arn:aws:s3:::lc-skills/sum/*'],
          },
          {
            Effect: 'Allow',
            Action: 's3:ListBucket',
            Resource: ['arn:aws:s3:::lc-skills'],
          },
        ],
      });
    });

    it('should refuse a recording location without a prefix', async () => {
      // Act
      const response = await callRoute(routes, '/service-roles', 'POST', {
        roleName: 'lc-role',
        recordingS3Uri: 's3://lc-recordings',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
    });
  });

  describe('POST /service-roles with the name of a role that exists', () => {
    const role = { roleName: 'lc-role' };

    beforeEach(() => {
      iamMock.on(CreateRoleCommand).rejects(
        new EntityAlreadyExistsException({
          message: 'Role with name lc-role already exists.',
          $metadata: { httpStatusCode: 409 },
        }),
      );
    });

    it('should use a role again that Playground made before', async () => {
      iamMock.on(GetRoleCommand).resolves({ Role: PLAYGROUND_ROLE });
      const response = await callRoute(routes, '/service-roles', 'POST', role);
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ role: { arn: PLAYGROUND_ROLE.Arn }, created: false });
    });

    it('should refuse the name of any other role', async () => {
      iamMock.on(GetRoleCommand).resolves({ Role: { ...PLAYGROUND_ROLE, Description: 'Mine' } });
      const response = await callRoute(routes, '/service-roles', 'POST', role);
      expect(response.status).toBe(409);
    });
  });

  describe('DELETE /service-roles/:roleName', () => {
    it('should delete a role that Playground made, with its policies', async () => {
      // Arrange
      iamMock.on(GetRoleCommand).resolves({ Role: PLAYGROUND_ROLE });
      iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['Recordings'] });
      iamMock.on(DeleteRolePolicyCommand).resolves({});
      iamMock.on(DeleteRoleCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/service-roles/lc-role', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(DeleteRolePolicyCommand)).toHaveLength(1);
      expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
        RoleName: 'lc-role',
      });
    });

    it('should keep a role that Playground did not make', async () => {
      iamMock.on(GetRoleCommand).resolves({ Role: { ...PLAYGROUND_ROLE, Description: 'Mine' } });
      const response = await callRoute(routes, '/service-roles/lc-role', 'DELETE');
      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
    });
  });

  describe('/tags', () => {
    it('should answer the tags of a resource', async () => {
      // Arrange
      controlMock
        .on(ListTagsForResourceCommand, { resourceArn: GATEWAY_ARN })
        .resolves({ tags: { team: 'orders' } });

      // Act
      const response = await callRoute(routes, `/tags?arn=${encodeURIComponent(GATEWAY_ARN)}`);

      // Assert
      expect(response).toEqual({ status: 200, body: { tags: { team: 'orders' } } });
    });

    it('should save only what the user changed and keep a tag that was added elsewhere', async () => {
      // Arrange
      controlMock
        .on(ListTagsForResourceCommand)
        .resolves({ tags: { team: 'orders', stage: 'dev', elsewhere: 'yes' } });
      controlMock.on(TagResourceCommand).resolves({});
      controlMock.on(UntagResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/tags', 'PUT', {
        arn: GATEWAY_ARN,
        tags: { team: 'sales' },
        loaded: { team: 'orders', stage: 'dev' },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(controlMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: GATEWAY_ARN,
        tagKeys: ['stage'],
      });
      expect(controlMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: GATEWAY_ARN,
        tags: { team: 'sales' },
      });
    });

    it('should put a removed tag back when the new tags are refused', async () => {
      // Arrange
      controlMock.on(ListTagsForResourceCommand).resolves({ tags: { stage: 'dev' } });
      controlMock.on(UntagResourceCommand).resolves({});
      controlMock
        .on(TagResourceCommand)
        .rejectsOnce(
          new ValidationException({
            message: 'Too many tags',
            reason: 'CannotParse',
            $metadata: { httpStatusCode: 400 },
          }),
        )
        .resolves({});

      // Act
      const response = await callRoute(routes, '/tags', 'PUT', {
        arn: GATEWAY_ARN,
        tags: { team: 'sales' },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(TagResourceCommand)[1]?.args[0].input).toEqual({
        resourceArn: GATEWAY_ARN,
        tags: { stage: 'dev' },
      });
    });

    it('should refuse the ARN of another service', async () => {
      const arn = 'arn:aws:sqs:us-east-1:000000000000:orders';
      const response = await callRoute(routes, `/tags?arn=${encodeURIComponent(arn)}`);
      expect(response.status).toBe(400);
    });
  });
});
