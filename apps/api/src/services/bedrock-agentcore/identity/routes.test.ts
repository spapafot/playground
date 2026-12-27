import {
  BedrockAgentCoreControlClient,
  CreateApiKeyCredentialProviderCommand,
  CreateWorkloadIdentityCommand,
  GetApiKeyCredentialProviderCommand,
  GetWorkloadIdentityCommand,
  ListApiKeyCredentialProvidersCommand,
  ListWorkloadIdentitiesCommand,
  UpdateApiKeyCredentialProviderCommand,
  UpdateWorkloadIdentityCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import {
  DescribeSecretCommand,
  GetSecretValueCommand,
  ResourceNotFoundException,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createIdentityRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const secretsMock = mockClient(SecretsManagerClient);
const routes = withApiErrors(createIdentityRoutes(createTestAgentCoreContext()));

const API_KEYS = '/api-key-credential-providers';
const IDENTITIES = '/workload-identities';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');
const UPDATED_AT = new Date('2026-12-21T10:00:00Z');
const KEY_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/key';
const SECRET_ARN = 'arn:aws:secretsmanager:us-east-1:000000000000:secret:lc-key';
const IDENTITY_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000:workload-identity/lc-ci';
const DATES = { createdAt: CREATED_AT.toISOString(), updatedAt: UPDATED_AT.toISOString() };

const STORED_AT = { secretArn: SECRET_ARN, secretJsonKey: null, secretVersionId: 'version-2' };

const STORED_KEY = {
  name: 'lc-key',
  credentialProviderArn: KEY_ARN,
  createdTime: CREATED_AT,
  lastUpdatedTime: UPDATED_AT,
};
const STORED_IDENTITY = {
  name: 'lc-ci',
  workloadIdentityArn: IDENTITY_ARN,
  createdTime: CREATED_AT,
  lastUpdatedTime: UPDATED_AT,
};

beforeEach(() => {
  controlMock.reset();
  controlMock.on(GetApiKeyCredentialProviderCommand).resolves({
    ...STORED_KEY,
    apiKeySecretArn: { secretArn: SECRET_ARN },
    apiKeySecretSource: 'MANAGED',
  });
  secretsMock.reset();
  secretsMock.on(DescribeSecretCommand, { SecretId: SECRET_ARN }).resolves({
    VersionIdsToStages: { 'version-1': ['AWSPREVIOUS'], 'version-2': ['AWSCURRENT'] },
  });
});

describe('API keys', () => {
  it('should list the keys of every page', async () => {
    controlMock
      .on(ListApiKeyCredentialProvidersCommand)
      .resolvesOnce({ credentialProviders: [STORED_KEY], nextToken: 'next' })
      .resolvesOnce({ credentialProviders: [{ ...STORED_KEY, name: 'lc-other' }] });
    const { body } = await callRoute(routes, API_KEYS);
    expect(body).toEqual({
      credentialProviders: [
        { name: 'lc-key', arn: KEY_ARN, ...DATES },
        { name: 'lc-other', arn: KEY_ARN, ...DATES },
      ],
    });
  });

  it('should add a key and answer where it is stored, not the key', async () => {
    // Arrange
    controlMock.on(CreateApiKeyCredentialProviderCommand).resolves({});
    const input = { name: 'lc-key', apiKey: 'top-secret' };

    // Act
    const { status, body } = await callRoute(routes, API_KEYS, 'POST', input);

    // Assert
    expect(status).toBe(201);
    const [call] = controlMock.commandCalls(CreateApiKeyCredentialProviderCommand);
    expect(call?.args[0].input).toEqual(input);
    expect(body).toEqual({
      credentialProvider: {
        name: 'lc-key',
        arn: KEY_ARN,
        ...DATES,
        ...STORED_AT,
        secretSource: 'MANAGED',
      },
    });
    expect(secretsMock.commandCalls(GetSecretValueCommand)).toHaveLength(0);
  });

  it('should show a provider whose secret was deleted', async () => {
    const error = { message: 'No such secret.', $metadata: { httpStatusCode: 400 } };
    secretsMock.on(DescribeSecretCommand).rejects(new ResourceNotFoundException(error));
    const { status, body } = await callRoute(routes, `${API_KEYS}/lc-key`);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      credentialProvider: { secretArn: SECRET_ARN, secretVersionId: null },
    });
  });

  it('should not repeat a refused key in the message', async () => {
    const input = { name: 'not a name', apiKey: 'top-secret' };
    const { status, body } = await callRoute(routes, API_KEYS, 'POST', input);
    expect(status).toBe(400);
    expect(JSON.stringify(body)).not.toContain('top-secret');
  });

  it('should replace the key of a provider that is as the page was opened', async () => {
    controlMock.on(UpdateApiKeyCredentialProviderCommand).resolves({});
    const { status } = await callRoute(routes, `${API_KEYS}/lc-key`, 'PUT', {
      apiKey: 'new-secret',
      loaded: STORED_AT,
    });
    expect(status).toBe(200);
    const [call] = controlMock.commandCalls(UpdateApiKeyCredentialProviderCommand);
    expect(call?.args[0].input).toEqual({ name: 'lc-key', apiKey: 'new-secret' });
  });

  // The date of the provider stays the same in all of these cases
  it.each([
    ['the key was replaced elsewhere', { secretVersionId: 'version-1' }],
    ['the provider got another secret elsewhere', { secretArn: `${SECRET_ARN}-of-the-user` }],
    ['the provider reads another key of the secret meanwhile', { secretJsonKey: 'key' }],
    ['the secret was missing before', { secretVersionId: null }],
  ])('should refuse a new key when %s', async (_case, before) => {
    const { status, body } = await callRoute(routes, `${API_KEYS}/lc-key`, 'PUT', {
      apiKey: 'new-secret',
      loaded: { ...STORED_AT, ...before },
    });
    expect(status).toBe(409);
    expect(body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(JSON.stringify(body)).not.toContain('new-secret');
    expect(controlMock.commandCalls(UpdateApiKeyCredentialProviderCommand)).toHaveLength(0);
  });
});

describe('workload identities', () => {
  it('should list the identities of every page', async () => {
    controlMock
      .on(ListWorkloadIdentitiesCommand)
      .resolvesOnce({ workloadIdentities: [STORED_IDENTITY], nextToken: 'next' })
      .resolvesOnce({ workloadIdentities: [{ ...STORED_IDENTITY, name: 'lc-cd' }] });
    const { body } = await callRoute(routes, IDENTITIES);
    expect(body).toEqual({
      workloadIdentities: [
        { name: 'lc-ci', arn: IDENTITY_ARN },
        { name: 'lc-cd', arn: IDENTITY_ARN },
      ],
    });
  });

  it('should create an identity without an empty map of tags', async () => {
    // Arrange
    controlMock.on(CreateWorkloadIdentityCommand).resolves({});
    controlMock.on(GetWorkloadIdentityCommand).resolves(STORED_IDENTITY);

    // Act
    const { status, body } = await callRoute(routes, IDENTITIES, 'POST', {
      name: 'lc-ci',
      tags: {},
    });

    // Assert
    expect(status).toBe(201);
    const [call] = controlMock.commandCalls(CreateWorkloadIdentityCommand);
    expect(call?.args[0].input).toEqual({ name: 'lc-ci', allowedResourceOauth2ReturnUrls: [] });
    expect(body).toEqual({
      workloadIdentity: { name: 'lc-ci', arn: IDENTITY_ARN, allowedReturnUrls: [], ...DATES },
    });
  });

  it('should keep a return URL that was added elsewhere', async () => {
    // Arrange: the page was opened with "a" and "b", and "c" was added since then
    controlMock.on(UpdateWorkloadIdentityCommand).resolves({});
    controlMock.on(GetWorkloadIdentityCommand).resolves({
      ...STORED_IDENTITY,
      allowedResourceOauth2ReturnUrls: ['https://a', 'https://b', 'https://c'],
    });

    // Act: the user removes "b" and adds "d"
    const { status } = await callRoute(routes, `${IDENTITIES}/lc-ci`, 'PATCH', {
      allowedReturnUrls: ['https://a', 'https://d'],
      loaded: ['https://a', 'https://b'],
    });

    // Assert
    expect(status).toBe(200);
    const [call] = controlMock.commandCalls(UpdateWorkloadIdentityCommand);
    expect(call?.args[0].input).toEqual({
      name: 'lc-ci',
      allowedResourceOauth2ReturnUrls: ['https://a', 'https://c', 'https://d'],
    });
  });

  it('should refuse a return URL without a scheme', async () => {
    const input = { name: 'lc-ci', allowedReturnUrls: ['example.com'] };
    expect((await callRoute(routes, IDENTITIES, 'POST', input)).status).toBe(400);
  });
});
