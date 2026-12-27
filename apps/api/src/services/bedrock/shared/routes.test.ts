import {
  BedrockClient,
  ListFoundationModelsCommand,
  ListInferenceProfilesCommand,
} from '@aws-sdk/client-bedrock';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  ListRolesCommand,
  PutRolePolicyCommand,
  type Role,
} from '@aws-sdk/client-iam';
import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createSharedRoutes } from './routes.js';
import { readServicePrincipals } from './shared-service.js';

const bedrockMock = mockClient(BedrockClient);
const iamMock = mockClient(IAMClient);
const s3Mock = mockClient(S3Client);
const routes = withApiErrors(createSharedRoutes(createTestBedrockContext()));

const MODEL_ARN =
  'arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-3-haiku-20240307-v1:0';
const COLLECTION_ARN = 'arn:aws:aoss:us-east-1:000000000000:collection/abc123';
const ROLE = {
  RoleName: 'lc-role',
  Arn: 'arn:aws:iam::000000000000:role/lc-role',
  Path: '/',
  RoleId: 'r2',
  CreateDate: new Date('2026-11-20T10:00:00Z'),
};
const BEDROCK_TRUST = encodeURIComponent(
  JSON.stringify({
    Statement: [{ Effect: 'Allow', Principal: { Service: 'bedrock.amazonaws.com' } }],
  }),
);

beforeEach(() => {
  bedrockMock.reset();
  iamMock.reset();
  s3Mock.reset();
});

describe('Bedrock shared routes', () => {
  describe('GET /model-options', () => {
    it('should return the models and every page of system inference profiles', async () => {
      // Arrange
      bedrockMock.on(ListFoundationModelsCommand).resolves({
        modelSummaries: [
          {
            modelId: 'anthropic.claude-3-haiku-20240307-v1:0',
            modelArn: MODEL_ARN,
            modelName: 'Claude 3 Haiku',
            providerName: 'Anthropic',
            inputModalities: ['TEXT', 'IMAGE'],
            outputModalities: ['TEXT'],
            responseStreamingSupported: true,
            inferenceTypesSupported: ['ON_DEMAND'],
            modelLifecycle: { status: 'ACTIVE' },
          },
        ],
      });
      bedrockMock
        .on(ListInferenceProfilesCommand)
        .resolvesOnce({
          inferenceProfileSummaries: [
            {
              inferenceProfileId: 'us.anthropic.claude-3-haiku-20240307-v1:0',
              inferenceProfileArn: 'arn:profile',
              inferenceProfileName: 'US Anthropic Claude 3 Haiku',
              models: [{ modelArn: MODEL_ARN }],
              status: 'ACTIVE',
              type: 'SYSTEM_DEFINED',
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ inferenceProfileSummaries: [] });

      // Act
      const response = await callRoute(routes, '/model-options');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        models: [
          {
            modelId: 'anthropic.claude-3-haiku-20240307-v1:0',
            modelArn: MODEL_ARN,
            modelName: 'Claude 3 Haiku',
            providerName: 'Anthropic',
            inputModalities: ['TEXT', 'IMAGE'],
            outputModalities: ['TEXT'],
            responseStreamingSupported: true,
            customizationsSupported: [],
            inferenceTypesSupported: ['ON_DEMAND'],
            lifecycleStatus: 'ACTIVE',
          },
        ],
        inferenceProfiles: [
          {
            id: 'us.anthropic.claude-3-haiku-20240307-v1:0',
            arn: 'arn:profile',
            name: 'US Anthropic Claude 3 Haiku',
            description: null,
            status: 'ACTIVE',
            modelArns: [MODEL_ARN],
          },
        ],
      });
      expect(bedrockMock.commandCalls(ListInferenceProfilesCommand)[0]?.args[0].input).toEqual({
        typeEquals: 'SYSTEM_DEFINED',
        nextToken: undefined,
      });
    });
  });

  describe('GET /service-roles', () => {
    it('should list every role with the services its trust policy names', async () => {
      // Arrange
      iamMock
        .on(ListRolesCommand)
        .resolvesOnce({
          Roles: [
            {
              RoleName: 'kb-role',
              Arn: 'arn:aws:iam::000000000000:role/kb-role',
              Path: '/',
              RoleId: 'r1',
              CreateDate: new Date('2026-11-20T10:00:00Z'),
              AssumeRolePolicyDocument: BEDROCK_TRUST,
            },
          ],
          IsTruncated: true,
          Marker: 'next',
        })
        .resolvesOnce({ Roles: [], IsTruncated: false });

      // Act
      const response = await callRoute(routes, '/service-roles');

      // Assert
      expect(response.body).toEqual({
        roles: [
          {
            name: 'kb-role',
            arn: 'arn:aws:iam::000000000000:role/kb-role',
            servicePrincipals: ['bedrock.amazonaws.com'],
            createdAt: '2026-11-20T10:00:00.000Z',
          },
        ],
      });
    });
  });

  describe('POST /service-roles', () => {
    it('should create a role that Bedrock can assume and answer 201', async () => {
      // Arrange
      iamMock.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'lc-role',
          Arn: 'arn:aws:iam::000000000000:role/lc-role',
          Path: '/',
          RoleId: 'r2',
          CreateDate: new Date('2026-11-20T10:00:00Z'),
        },
      });

      // Act
      const response = await callRoute(routes, '/service-roles', 'POST', { roleName: 'lc-role' });

      // Assert
      expect(response.status).toBe(201);
      const input = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
      expect(JSON.parse(input?.AssumeRolePolicyDocument ?? '{}')).toMatchObject({
        Statement: [{ Principal: { Service: 'bedrock.amazonaws.com' }, Action: 'sts:AssumeRole' }],
      });
    });

    describe('when a role of that name is there already', () => {
      const createAgain = async (existing: Partial<Role>) => {
        iamMock.on(CreateRoleCommand).rejects(
          Object.assign(new Error('Role with name lc-role already exists.'), {
            name: 'EntityAlreadyExistsException',
            $metadata: { httpStatusCode: 409 },
          }),
        );
        iamMock.on(GetRoleCommand).resolves({
          Role: {
            ...ROLE,
            Description: 'Created by Playground for Amazon Bedrock',
            AssumeRolePolicyDocument: BEDROCK_TRUST,
            ...existing,
          },
        });
        return callRoute(routes, '/service-roles', 'POST', { roleName: 'lc-role' });
      };

      it('should answer the role that an earlier try of the form made', async () => {
        // Act
        const response = await createAgain({});

        // Assert
        expect(response.status).toBe(201);
        expect(response.body).toMatchObject({
          role: { name: 'lc-role', arn: ROLE.Arn },
          created: false,
        });
      });

      it.each([
        ['somebody else made', { Description: 'Admins' }],
        ['trusts another service', { AssumeRolePolicyDocument: encodeURIComponent('{}') }],
      ])('should refuse a role that %s', async (_label, existing) => {
        // Act
        const response = await createAgain(existing);

        // Assert
        expect(response.status).toBe(409);
      });
    });

    describe('for a knowledge base on a collection', () => {
      const POLICY_NAME = 'AmazonBedrockOSSPolicyForKnowledgeBase_abc123';

      it('should take the stored ARN of a collection that ends with its name', async () => {
        // Arrange
        iamMock.on(CreateRoleCommand).resolves({ Role: ROLE });
        iamMock.on(PutRolePolicyCommand).resolves({});

        // Act
        const response = await callRoute(routes, '/service-roles', 'POST', {
          roleName: 'lc-role',
          collectionArn: 'arn:aws:aoss:us-east-1:000000000000:collection/lc-collection',
        });

        // Assert
        expect(response.status).toBe(201);
      });

      it('should let the role use exactly that collection', async () => {
        // Arrange
        iamMock.on(CreateRoleCommand).resolves({ Role: ROLE });
        iamMock.on(PutRolePolicyCommand).resolves({});

        // Act
        const response = await callRoute(routes, '/service-roles', 'POST', {
          roleName: 'lc-role',
          collectionArn: COLLECTION_ARN,
        });

        // Assert
        expect(response.status).toBe(201);
        const policy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
        expect(policy).toMatchObject({ RoleName: 'lc-role', PolicyName: POLICY_NAME });
        expect(JSON.parse(policy?.PolicyDocument ?? '{}')).toEqual({
          Version: '2012-10-17',
          Statement: [
            { Effect: 'Allow', Action: ['aoss:APIAccessAll'], Resource: [COLLECTION_ARN] },
          ],
        });
      });

      it('should delete the new role again when it gets no permission', async () => {
        // Arrange
        iamMock.on(CreateRoleCommand).resolves({ Role: ROLE });
        iamMock.on(PutRolePolicyCommand).rejects(new Error('No policy.'));
        iamMock.on(GetRoleCommand).resolves({
          Role: { ...ROLE, Description: 'Created by Playground for Amazon Bedrock' },
        });
        iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
        iamMock.on(DeleteRoleCommand).resolves({});

        // Act
        const response = await callRoute(routes, '/service-roles', 'POST', {
          roleName: 'lc-role',
          collectionArn: COLLECTION_ARN,
        });

        // Assert
        expect(response.status).toBeGreaterThanOrEqual(400);
        expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
      });
    });

    it('should refuse a role name IAM would reject', async () => {
      // Act
      const response = await callRoute(routes, '/service-roles', 'POST', { roleName: 'has space' });

      // Assert
      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
    });
  });

  describe('DELETE /service-roles/:roleName', () => {
    it('should delete a role that Playground made', async () => {
      // Arrange
      iamMock.on(GetRoleCommand).resolves({
        Role: { ...ROLE, Description: 'Created by Playground for Amazon Bedrock' },
      });
      iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
      iamMock.on(DeleteRoleCommand).resolves({});

      // Act
      const response = await callRoute(routes, '/service-roles/lc-role', 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
        RoleName: 'lc-role',
      });
    });

    it('should keep a role that somebody else made', async () => {
      // Arrange
      iamMock.on(GetRoleCommand).resolves({ Role: { ...ROLE, Description: 'Admins' } });

      // Act
      const response = await callRoute(routes, '/service-roles/lc-role', 'DELETE');

      // Assert
      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
    });
  });

  describe('GET /s3-buckets', () => {
    it('should list the buckets by name', async () => {
      // Arrange
      s3Mock.on(ListBucketsCommand).resolves({
        Buckets: [{ Name: 'data', CreationDate: new Date('2026-11-20T10:00:00Z') }],
      });

      // Act
      const response = await callRoute(routes, '/s3-buckets');

      // Assert
      expect(response.body).toEqual({
        buckets: [{ name: 'data', createdAt: '2026-11-20T10:00:00.000Z' }],
      });
    });
  });
});

describe('readServicePrincipals', () => {
  it('should read one statement with a list of services', () => {
    // Arrange
    const policy = encodeURIComponent(
      JSON.stringify({
        Statement: { Principal: { Service: ['a.amazonaws.com', 'b.amazonaws.com'] } },
      }),
    );

    // Act
    const principals = readServicePrincipals(policy);

    // Assert
    expect(principals).toEqual(['a.amazonaws.com', 'b.amazonaws.com']);
  });

  it('should return no services for a policy that cannot be parsed', () => {
    // Act
    const principals = readServicePrincipals('%7Bnot json');

    // Assert
    expect(principals).toEqual([]);
  });
});
