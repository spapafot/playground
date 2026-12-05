import {
  BedrockAgentCoreClient,
  ConflictException,
  DeleteBatchEvaluationCommand,
  GetBatchEvaluationCommand,
  ListBatchEvaluationsCommand,
  StartBatchEvaluationCommand,
  StopBatchEvaluationCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import {
  BedrockAgentCoreControlClient,
  CreateMemoryCommand,
  CreateOauth2CredentialProviderCommand,
  DeleteMemoryCommand,
  DeleteOauth2CredentialProviderCommand,
  GetMemoryCommand,
  GetOauth2CredentialProviderCommand,
  GetTokenVaultCommand,
  ListMemoriesCommand,
  ListOauth2CredentialProvidersCommand,
  ResourceNotFoundException,
  SetTokenVaultCMKCommand,
  UpdateMemoryCommand,
  UpdateOauth2CredentialProviderCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createIdentityMemoryRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const dataMock = mockClient(BedrockAgentCoreClient);
const routes = withApiErrors(createIdentityMemoryRoutes(createTestAgentCoreContext()));

const ACCOUNT = '000000000000';
const CREATED_AT = new Date('2026-11-20T20:52:57.489Z');
const UPDATED_AT = new Date('2026-11-20T21:10:00.000Z');
const PROVIDER_NAME = 'lc-google';
const PROVIDER_ARN = `arn:aws:bedrock-agentcore:us-east-1:${ACCOUNT}:token-vault/default/oauth2credentialprovider/${PROVIDER_NAME}`;
const SECRET_ARN = `arn:aws:secretsmanager:us-east-1:${ACCOUNT}:secret:bedrock-agentcore-identity/default/oauth2/${PROVIDER_NAME}-abc123`;
const MEMORY_ID = 'lc_memory-kuobcachk8';
const MEMORY_ARN = `arn:aws:bedrock-agentcore:us-east-1:${ACCOUNT}:memory/${MEMORY_ID}`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-memory-role`;
const EVALUATION_ID = 'lc_eval-d409800014';
const EVALUATION_ARN = `arn:aws:bedrock-agentcore:us-east-1:${ACCOUNT}:batch-evaluate/${EVALUATION_ID}`;
const KMS_KEY_ARN = `arn:aws:kms:us-east-1:${ACCOUNT}:key/00000000-0000-0000-0000-000000000000`;
const SEMANTIC_NAMESPACE = '/strategies/{memoryStrategyId}/actors/{actorId}';

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

function googleProvider(clientId = 'client-1') {
  return {
    name: PROVIDER_NAME,
    credentialProviderArn: PROVIDER_ARN,
    credentialProviderVendor: 'GoogleOauth2' as const,
    clientSecretArn: { secretArn: SECRET_ARN },
    oauth2ProviderConfigOutput: {
      googleOauth2ProviderConfig: {
        clientId,
        oauthDiscovery: {
          discoveryUrl: 'https://accounts.google.com/.well-known/openid-configuration',
        },
      },
    },
    status: 'READY' as const,
    createdTime: CREATED_AT,
    lastUpdatedTime: UPDATED_AT,
  };
}

function memory(overrides: Record<string, unknown> = {}) {
  return {
    id: MEMORY_ID,
    arn: MEMORY_ARN,
    name: 'lc_memory',
    description: 'Team memory',
    eventExpiryDuration: 30,
    status: 'ACTIVE' as const,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    strategies: [
      {
        strategyId: 'Semantic-bghfccas0a',
        name: 'Semantic',
        type: 'SEMANTIC' as const,
        namespaces: [SEMANTIC_NAMESPACE],
        namespaceTemplates: [SEMANTIC_NAMESPACE],
        status: 'ACTIVE' as const,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      },
    ],
    ...overrides,
  };
}

function evaluation(overrides: Record<string, unknown> = {}) {
  return {
    batchEvaluationId: EVALUATION_ID,
    batchEvaluationArn: EVALUATION_ARN,
    batchEvaluationName: 'lc_eval',
    status: 'PENDING' as const,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    evaluators: [{ evaluatorId: 'Builtin.Helpfulness' }],
    dataSourceConfig: {
      cloudWatchLogs: {
        serviceNames: ['lc_agent.DEFAULT'],
        logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
        filterConfig: { sessionIds: ['session-1'] },
      },
    },
    ...overrides,
  };
}

beforeEach(() => {
  controlMock.reset();
  dataMock.reset();
});

describe('AgentCore identity and memory routes', () => {
  describe('OAuth2 credential providers', () => {
    it('should list every page of OAuth clients', async () => {
      // Arrange
      controlMock
        .on(ListOauth2CredentialProvidersCommand)
        .resolvesOnce({
          credentialProviders: [
            {
              name: PROVIDER_NAME,
              credentialProviderArn: PROVIDER_ARN,
              credentialProviderVendor: 'GoogleOauth2',
              createdTime: CREATED_AT,
              lastUpdatedTime: UPDATED_AT,
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({ credentialProviders: [] });

      // Act
      const response = await callRoute(routes, '/oauth2-credential-providers');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          credentialProviders: [
            {
              name: PROVIDER_NAME,
              arn: PROVIDER_ARN,
              vendor: 'GoogleOauth2',
              createdAt: CREATED_AT.toISOString(),
              updatedAt: UPDATED_AT.toISOString(),
            },
          ],
        },
      });
      expect(controlMock.commandCalls(ListOauth2CredentialProvidersCommand)).toHaveLength(2);
    });

    it('should create a Google client and answer 201 without the secret', async () => {
      // Arrange
      controlMock.on(CreateOauth2CredentialProviderCommand).resolves({
        name: PROVIDER_NAME,
        credentialProviderArn: PROVIDER_ARN,
        clientSecretArn: { secretArn: SECRET_ARN },
      });
      controlMock.on(GetOauth2CredentialProviderCommand).resolves(googleProvider());

      // Act
      const response = await callRoute(routes, '/oauth2-credential-providers', 'POST', {
        name: PROVIDER_NAME,
        vendor: 'GoogleOauth2',
        clientId: 'client-1',
        clientSecret: 'top-secret',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        credentialProvider: {
          name: PROVIDER_NAME,
          arn: PROVIDER_ARN,
          vendor: 'GoogleOauth2',
          status: 'READY',
          failureReason: null,
          clientId: 'client-1',
          discoveryUrl: 'https://accounts.google.com/.well-known/openid-configuration',
          authorizationServerMetadata: null,
          callbackUrl: null,
          clientSecretArn: SECRET_ARN,
          createdAt: CREATED_AT.toISOString(),
          updatedAt: UPDATED_AT.toISOString(),
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('top-secret');
      expect(
        controlMock.commandCalls(CreateOauth2CredentialProviderCommand)[0]?.args[0].input,
      ).toEqual({
        name: PROVIDER_NAME,
        credentialProviderVendor: 'GoogleOauth2',
        oauth2ProviderConfigInput: {
          googleOauth2ProviderConfig: { clientId: 'client-1', clientSecret: 'top-secret' },
        },
      });
    });

    it('should send a custom provider with its authorization server metadata', async () => {
      // Arrange
      controlMock.on(CreateOauth2CredentialProviderCommand).resolves({});
      controlMock.on(GetOauth2CredentialProviderCommand).resolves({
        ...googleProvider(),
        credentialProviderVendor: 'CustomOauth2',
        oauth2ProviderConfigOutput: {
          customOauth2ProviderConfig: {
            clientId: 'client-1',
            oauthDiscovery: {
              authorizationServerMetadata: {
                issuer: 'https://idp.example.com',
                authorizationEndpoint: 'https://idp.example.com/authorize',
                tokenEndpoint: 'https://idp.example.com/token',
                responseTypes: ['code'],
              },
            },
          },
        },
      });
      const metadata = {
        issuer: 'https://idp.example.com',
        authorizationEndpoint: 'https://idp.example.com/authorize',
        tokenEndpoint: 'https://idp.example.com/token',
      };

      // Act
      const response = await callRoute(routes, '/oauth2-credential-providers', 'POST', {
        name: PROVIDER_NAME,
        vendor: 'CustomOauth2',
        clientId: 'client-1',
        clientSecret: 'secret',
        authorizationServerMetadata: metadata,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(
        (response.body?.credentialProvider as Record<string, unknown>).authorizationServerMetadata,
      ).toEqual({ ...metadata, responseTypes: ['code'] });
      expect(
        controlMock.commandCalls(CreateOauth2CredentialProviderCommand)[0]?.args[0].input
          .oauth2ProviderConfigInput,
      ).toEqual({
        customOauth2ProviderConfig: {
          clientId: 'client-1',
          clientSecret: 'secret',
          oauthDiscovery: { authorizationServerMetadata: metadata },
        },
      });
    });

    it('should send the tenant of a Microsoft client', async () => {
      // Arrange
      controlMock.on(CreateOauth2CredentialProviderCommand).resolves({});
      controlMock.on(GetOauth2CredentialProviderCommand).resolves(googleProvider());

      // Act
      await callRoute(routes, '/oauth2-credential-providers', 'POST', {
        name: PROVIDER_NAME,
        vendor: 'MicrosoftOauth2',
        clientId: 'client-1',
        clientSecret: 'secret',
        tenantId: 'tenant-1',
      });

      // Assert
      expect(
        controlMock.commandCalls(CreateOauth2CredentialProviderCommand)[0]?.args[0].input
          .oauth2ProviderConfigInput,
      ).toEqual({
        microsoftOauth2ProviderConfig: {
          clientId: 'client-1',
          clientSecret: 'secret',
          tenantId: 'tenant-1',
        },
      });
    });

    it.each([
      ['a custom provider without a discovery', { vendor: 'CustomOauth2' }],
      [
        'a built-in vendor with a discovery URL',
        { vendor: 'GoogleOauth2', discoveryUrl: 'https://idp.example.com/.well-known/x' },
      ],
      ['a tenant on a vendor other than Microsoft', { vendor: 'SlackOauth2', tenantId: 't' }],
      ['a name with spaces', { vendor: 'GoogleOauth2', name: 'bad name' }],
    ])('should refuse %s', async (_case, overrides) => {
      // Act
      const response = await callRoute(routes, '/oauth2-credential-providers', 'POST', {
        name: PROVIDER_NAME,
        clientId: 'client-1',
        clientSecret: 'secret',
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(CreateOauth2CredentialProviderCommand)).toHaveLength(0);
    });

    it('should answer 404 for a missing client', async () => {
      // Arrange
      controlMock
        .on(GetOauth2CredentialProviderCommand)
        .rejects(notFound('CredentialProvider not found'));

      // Act
      const response = await callRoute(routes, '/oauth2-credential-providers/missing');

      // Assert
      expect(response.status).toBe(404);
    });

    it('should update a client with the whole configuration', async () => {
      // Arrange
      controlMock.on(UpdateOauth2CredentialProviderCommand).resolves({});
      controlMock.on(GetOauth2CredentialProviderCommand).resolves(googleProvider('client-2'));

      // Act
      const response = await callRoute(
        routes,
        `/oauth2-credential-providers/${PROVIDER_NAME}`,
        'PUT',
        { vendor: 'GoogleOauth2', clientId: 'client-2', clientSecret: 'new-secret' },
      );

      // Assert
      expect(response.status).toBe(200);
      expect((response.body?.credentialProvider as Record<string, unknown>).clientId).toBe(
        'client-2',
      );
      expect(
        controlMock.commandCalls(UpdateOauth2CredentialProviderCommand)[0]?.args[0].input,
      ).toEqual({
        name: PROVIDER_NAME,
        credentialProviderVendor: 'GoogleOauth2',
        oauth2ProviderConfigInput: {
          googleOauth2ProviderConfig: { clientId: 'client-2', clientSecret: 'new-secret' },
        },
      });
    });

    it('should delete a client and answer 204', async () => {
      // Arrange
      controlMock.on(DeleteOauth2CredentialProviderCommand).resolves({});

      // Act
      const response = await callRoute(
        routes,
        `/oauth2-credential-providers/${PROVIDER_NAME}`,
        'DELETE',
      );

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(
        controlMock.commandCalls(DeleteOauth2CredentialProviderCommand)[0]?.args[0].input,
      ).toEqual({ name: PROVIDER_NAME });
    });

    it('should answer 409 with the emulator message for a duplicate name', async () => {
      // Arrange
      controlMock.on(CreateOauth2CredentialProviderCommand).rejects(
        new ValidationException({
          message: `Credential provider with name: ${PROVIDER_NAME} already exists`,
          $metadata: { httpStatusCode: 400 },
          reason: 'FieldValidationFailed',
        }),
      );

      // Act
      const response = await callRoute(routes, '/oauth2-credential-providers', 'POST', {
        name: PROVIDER_NAME,
        vendor: 'GoogleOauth2',
        clientId: 'client-1',
        clientSecret: 'secret',
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: 'ValidationException',
          message: `Credential provider with name: ${PROVIDER_NAME} already exists`,
        },
      });
    });
  });

  describe('token vault', () => {
    it('should read the default token vault key', async () => {
      // Arrange
      controlMock.on(GetTokenVaultCommand).resolves({
        tokenVaultId: 'default',
        kmsConfiguration: { keyType: 'ServiceManagedKey' },
        lastModifiedDate: UPDATED_AT,
      });

      // Act
      const response = await callRoute(routes, '/token-vault');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          tokenVault: {
            id: 'default',
            keyType: 'ServiceManagedKey',
            kmsKeyArn: null,
            lastModifiedAt: UPDATED_AT.toISOString(),
          },
        },
      });
    });

    it('should set a customer managed key', async () => {
      // Arrange
      controlMock.on(SetTokenVaultCMKCommand).resolves({
        tokenVaultId: 'default',
        kmsConfiguration: { keyType: 'CustomerManagedKey', kmsKeyArn: KMS_KEY_ARN },
        lastModifiedDate: UPDATED_AT,
      });

      // Act
      const response = await callRoute(routes, '/token-vault', 'PUT', {
        keyType: 'CustomerManagedKey',
        kmsKeyArn: KMS_KEY_ARN,
      });

      // Assert
      expect(response.status).toBe(200);
      expect((response.body?.tokenVault as Record<string, unknown>).kmsKeyArn).toBe(KMS_KEY_ARN);
      expect(controlMock.commandCalls(SetTokenVaultCMKCommand)[0]?.args[0].input).toEqual({
        kmsConfiguration: { keyType: 'CustomerManagedKey', kmsKeyArn: KMS_KEY_ARN },
      });
    });

    it('should drop the key ARN when switching back to the AWS managed key', async () => {
      // Arrange
      controlMock.on(SetTokenVaultCMKCommand).resolves({
        tokenVaultId: 'default',
        kmsConfiguration: { keyType: 'ServiceManagedKey' },
        lastModifiedDate: UPDATED_AT,
      });

      // Act
      await callRoute(routes, '/token-vault', 'PUT', {
        keyType: 'ServiceManagedKey',
        kmsKeyArn: KMS_KEY_ARN,
      });

      // Assert
      expect(controlMock.commandCalls(SetTokenVaultCMKCommand)[0]?.args[0].input).toEqual({
        kmsConfiguration: { keyType: 'ServiceManagedKey', kmsKeyArn: undefined },
      });
    });

    it('should refuse a customer managed key without its ARN', async () => {
      // Act
      const response = await callRoute(routes, '/token-vault', 'PUT', {
        keyType: 'CustomerManagedKey',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(SetTokenVaultCMKCommand)).toHaveLength(0);
    });
  });

  describe('memories', () => {
    it('should list each memory with its strategies as GetMemory reads it', async () => {
      // Arrange
      controlMock.on(ListMemoriesCommand).resolves({
        memories: [
          {
            id: MEMORY_ID,
            arn: MEMORY_ARN,
            status: 'ACTIVE',
            createdAt: CREATED_AT,
            updatedAt: UPDATED_AT,
          },
        ],
      });
      controlMock.on(GetMemoryCommand).resolves({ memory: memory() });

      // Act
      const response = await callRoute(routes, '/memories');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          memories: [
            {
              id: MEMORY_ID,
              arn: MEMORY_ARN,
              name: 'lc_memory',
              description: 'Team memory',
              status: 'ACTIVE',
              failureReason: null,
              eventExpiryDays: 30,
              executionRoleArn: null,
              encryptionKeyArn: null,
              managedBy: null,
              strategies: [
                {
                  id: 'Semantic-bghfccas0a',
                  name: 'Semantic',
                  type: 'SEMANTIC',
                  description: null,
                  namespaces: [SEMANTIC_NAMESPACE],
                  status: 'ACTIVE',
                  createdAt: CREATED_AT.toISOString(),
                  updatedAt: CREATED_AT.toISOString(),
                },
              ],
              createdAt: CREATED_AT.toISOString(),
              updatedAt: UPDATED_AT.toISOString(),
            },
          ],
        },
      });
    });

    it('should keep a memory that finished deleting between the list and the read', async () => {
      // Arrange
      controlMock.on(ListMemoriesCommand).resolves({
        memories: [
          {
            id: MEMORY_ID,
            arn: MEMORY_ARN,
            status: 'DELETING',
            createdAt: CREATED_AT,
            updatedAt: UPDATED_AT,
          },
        ],
      });
      controlMock.on(GetMemoryCommand).rejects(notFound('Memory not found'));

      // Act
      const response = await callRoute(routes, '/memories');

      // Assert
      expect(response.status).toBe(200);
      const [listed] = response.body?.memories as Record<string, unknown>[];
      expect(listed).toMatchObject({ id: MEMORY_ID, name: 'lc_memory', status: 'DELETING' });
    });

    it('should create a memory with one member per strategy type and answer 201', async () => {
      // Arrange
      controlMock.on(CreateMemoryCommand).resolves({ memory: memory({ status: 'CREATING' }) });

      // Act
      const response = await callRoute(routes, '/memories', 'POST', {
        name: 'lc_memory',
        description: 'Team memory',
        eventExpiryDays: 30,
        executionRoleArn: ROLE_ARN,
        strategies: [
          { type: 'SEMANTIC', name: 'Semantic', namespaces: [SEMANTIC_NAMESPACE] },
          { type: 'SUMMARIZATION', name: 'Summary', description: 'Per session', namespaces: [] },
          { type: 'USER_PREFERENCE', name: 'Preferences' },
        ],
      });

      // Assert
      expect(response.status).toBe(201);
      expect((response.body?.memory as Record<string, unknown>).status).toBe('CREATING');
      expect(controlMock.commandCalls(CreateMemoryCommand)[0]?.args[0].input).toEqual({
        name: 'lc_memory',
        description: 'Team memory',
        eventExpiryDuration: 30,
        memoryExecutionRoleArn: ROLE_ARN,
        memoryStrategies: [
          {
            semanticMemoryStrategy: {
              name: 'Semantic',
              description: undefined,
              namespaces: [SEMANTIC_NAMESPACE],
            },
          },
          {
            summaryMemoryStrategy: {
              name: 'Summary',
              description: 'Per session',
              namespaces: undefined,
            },
          },
          {
            userPreferenceMemoryStrategy: {
              name: 'Preferences',
              description: undefined,
              namespaces: undefined,
            },
          },
        ],
      });
    });

    it.each([
      ['a name with a hyphen', { name: 'lc-memory' }],
      ['an expiry under 7 days', { eventExpiryDays: 3 }],
      ['an expiry over 365 days', { eventExpiryDays: 400 }],
      [
        'a namespace with a space',
        { strategies: [{ type: 'SEMANTIC', name: 'S', namespaces: ['/a b'] }] },
      ],
      ['an unknown strategy type', { strategies: [{ type: 'CUSTOM', name: 'S' }] }],
    ])('should refuse %s', async (_case, overrides) => {
      // Act
      const response = await callRoute(routes, '/memories', 'POST', {
        name: 'lc_memory',
        eventExpiryDays: 30,
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(CreateMemoryCommand)).toHaveLength(0);
    });

    it('should add, modify and delete strategies in one update', async () => {
      // Arrange
      controlMock.on(UpdateMemoryCommand).resolves({ memory: memory({ status: 'UPDATING' }) });

      // Act
      const response = await callRoute(routes, `/memories/${MEMORY_ID}`, 'PATCH', {
        description: 'New description',
        eventExpiryDays: 60,
        addStrategies: [{ type: 'SUMMARIZATION', name: 'Summary' }],
        modifyStrategies: [
          { id: 'Semantic-bghfccas0a', description: 'Facts', namespaces: ['/facts/{actorId}'] },
        ],
        deleteStrategyIds: ['UserPref-nm8w4odqoi'],
      });

      // Assert
      expect(response.status).toBe(200);
      expect(controlMock.commandCalls(UpdateMemoryCommand)[0]?.args[0].input).toEqual({
        memoryId: MEMORY_ID,
        description: 'New description',
        eventExpiryDuration: 60,
        memoryStrategies: {
          addMemoryStrategies: [
            {
              summaryMemoryStrategy: {
                name: 'Summary',
                description: undefined,
                namespaces: undefined,
              },
            },
          ],
          modifyMemoryStrategies: [
            {
              memoryStrategyId: 'Semantic-bghfccas0a',
              description: 'Facts',
              namespaces: ['/facts/{actorId}'],
            },
          ],
          deleteMemoryStrategies: [{ memoryStrategyId: 'UserPref-nm8w4odqoi' }],
        },
      });
    });

    it('should leave the strategies alone when only the expiry changes', async () => {
      // Arrange
      controlMock.on(UpdateMemoryCommand).resolves({ memory: memory() });

      // Act
      await callRoute(routes, `/memories/${MEMORY_ID}`, 'PATCH', { eventExpiryDays: 90 });

      // Assert
      expect(controlMock.commandCalls(UpdateMemoryCommand)[0]?.args[0].input).toEqual({
        memoryId: MEMORY_ID,
        description: undefined,
        eventExpiryDuration: 90,
        memoryStrategies: undefined,
      });
    });

    it('should refuse an empty description, which the emulator cannot store', async () => {
      // Act
      const response = await callRoute(routes, `/memories/${MEMORY_ID}`, 'PATCH', {
        description: '',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(UpdateMemoryCommand)).toHaveLength(0);
    });

    it('should answer 404 for a missing memory', async () => {
      // Arrange
      controlMock.on(GetMemoryCommand).rejects(notFound('Memory not found'));

      // Act
      const response = await callRoute(routes, '/memories/lc_missing-abcdefghij');

      // Assert
      expect(response.status).toBe(404);
    });

    it('should delete a memory and answer 204', async () => {
      // Arrange
      controlMock.on(DeleteMemoryCommand).resolves({ memoryId: MEMORY_ID, status: 'DELETING' });

      // Act
      const response = await callRoute(routes, `/memories/${MEMORY_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(controlMock.commandCalls(DeleteMemoryCommand)[0]?.args[0].input).toEqual({
        memoryId: MEMORY_ID,
      });
    });
  });

  describe('batch evaluations', () => {
    it('should list every page of batch evaluations', async () => {
      // Arrange
      const summary = { ...evaluation({ status: 'COMPLETED' }), dataSourceConfig: undefined };
      dataMock
        .on(ListBatchEvaluationsCommand)
        .resolvesOnce({ batchEvaluations: [summary], nextToken: 'page-2' })
        .resolvesOnce({ batchEvaluations: [] });

      // Act
      const response = await callRoute(routes, '/batch-evaluations');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          batchEvaluations: [
            {
              id: EVALUATION_ID,
              arn: EVALUATION_ARN,
              name: 'lc_eval',
              description: null,
              status: 'COMPLETED',
              evaluatorIds: ['Builtin.Helpfulness'],
              dataSource: null,
              results: null,
              errorDetails: [],
              createdAt: CREATED_AT.toISOString(),
              updatedAt: CREATED_AT.toISOString(),
            },
          ],
        },
      });
    });

    it('should start an evaluation on CloudWatch Logs and answer 201 as Get reads it', async () => {
      // Arrange
      dataMock.on(StartBatchEvaluationCommand).resolves({
        batchEvaluationId: EVALUATION_ID,
        batchEvaluationArn: EVALUATION_ARN,
        batchEvaluationName: 'lc_eval',
        status: 'PENDING',
        createdAt: CREATED_AT,
      });
      dataMock.on(GetBatchEvaluationCommand).resolves(evaluation());

      // Act
      const response = await callRoute(routes, '/batch-evaluations', 'POST', {
        name: 'lc_eval',
        description: 'Nightly run',
        evaluatorIds: ['Builtin.Helpfulness', 'Builtin.Correctness'],
        serviceNames: ['lc_agent.DEFAULT'],
        logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
        logGroupNamePrefixes: [],
        sessionIds: ['session-1'],
      });

      // Assert
      expect(response.status).toBe(201);
      expect((response.body?.batchEvaluation as Record<string, unknown>).dataSource).toEqual({
        serviceNames: ['lc_agent.DEFAULT'],
        logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
        logGroupNamePrefixes: [],
        sessionIds: ['session-1'],
      });
      expect(dataMock.commandCalls(StartBatchEvaluationCommand)[0]?.args[0].input).toEqual({
        batchEvaluationName: 'lc_eval',
        description: 'Nightly run',
        evaluators: [
          { evaluatorId: 'Builtin.Helpfulness' },
          { evaluatorId: 'Builtin.Correctness' },
        ],
        dataSourceConfig: {
          cloudWatchLogs: {
            serviceNames: ['lc_agent.DEFAULT'],
            logGroupNames: ['/aws/bedrock-agentcore/runtimes/lc'],
            logGroupNamePrefixes: undefined,
            filterConfig: { sessionIds: ['session-1'] },
          },
        },
      });
      expect(dataMock.commandCalls(GetBatchEvaluationCommand)[0]?.args[0].input).toEqual({
        batchEvaluationId: EVALUATION_ID,
      });
    });

    it.each([
      ['no service name', { serviceNames: [] }],
      [
        'more than 10 evaluators',
        { evaluatorIds: Array.from({ length: 11 }, (_value, index) => `Builtin.E${index}`) },
      ],
      ['an evaluator id outside the patterns', { evaluatorIds: ['my evaluator'] }],
      ['a log group name with a space', { logGroupNames: ['bad name'] }],
      ['a description over 200 characters', { description: 'x'.repeat(201) }],
    ])('should refuse %s', async (_case, overrides) => {
      // Act
      const response = await callRoute(routes, '/batch-evaluations', 'POST', {
        name: 'lc_eval',
        serviceNames: ['svc'],
        ...overrides,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(dataMock.commandCalls(StartBatchEvaluationCommand)).toHaveLength(0);
    });

    it('should read the results and errors of a finished evaluation', async () => {
      // Arrange
      dataMock.on(GetBatchEvaluationCommand).resolves(
        evaluation({
          status: 'COMPLETED_WITH_ERRORS',
          errorDetails: ['One session had no spans'],
          evaluationResults: {
            numberOfSessionsCompleted: 3,
            numberOfSessionsFailed: 1,
            totalNumberOfSessions: 4,
            evaluatorSummaries: [
              {
                evaluatorId: 'Builtin.Helpfulness',
                statistics: { averageScore: 0.75 },
                totalEvaluated: 3,
                totalFailed: 1,
              },
            ],
          },
        }),
      );

      // Act
      const response = await callRoute(routes, `/batch-evaluations/${EVALUATION_ID}`);

      // Assert
      const batchEvaluation = response.body?.batchEvaluation as Record<string, unknown>;
      expect(batchEvaluation.errorDetails).toEqual(['One session had no spans']);
      expect(batchEvaluation.results).toEqual({
        sessionsCompleted: 3,
        sessionsInProgress: null,
        sessionsFailed: 1,
        sessionsIgnored: null,
        totalSessions: 4,
        evaluators: [
          {
            evaluatorId: 'Builtin.Helpfulness',
            averageScore: 0.75,
            totalEvaluated: 3,
            totalFailed: 1,
          },
        ],
      });
    });

    it('should stop an evaluation and answer 204', async () => {
      // Arrange
      dataMock.on(StopBatchEvaluationCommand).resolves({
        batchEvaluationId: EVALUATION_ID,
        batchEvaluationArn: EVALUATION_ARN,
        status: 'STOPPING',
      });

      // Act
      const response = await callRoute(routes, `/batch-evaluations/${EVALUATION_ID}/stop`, 'POST');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
    });

    it('should answer 409 when deleting an evaluation that still runs', async () => {
      // Arrange
      dataMock.on(DeleteBatchEvaluationCommand).rejects(
        new ConflictException({
          message: 'Cannot delete batch evaluation in status PENDING.',
          $metadata: { httpStatusCode: 409 },
        }),
      );

      // Act
      const response = await callRoute(routes, `/batch-evaluations/${EVALUATION_ID}`, 'DELETE');

      // Assert
      expect(response.status).toBe(409);
    });

    it('should delete a finished evaluation and answer 204', async () => {
      // Arrange
      dataMock.on(DeleteBatchEvaluationCommand).resolves({
        batchEvaluationId: EVALUATION_ID,
        batchEvaluationArn: EVALUATION_ARN,
        status: 'DELETING',
      });

      // Act
      const response = await callRoute(routes, `/batch-evaluations/${EVALUATION_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
    });
  });
});
