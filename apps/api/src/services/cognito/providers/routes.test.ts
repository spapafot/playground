import type { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import {
  CognitoIdentityProviderClient,
  CreateIdentityProviderCommand,
  DeleteIdentityProviderCommand,
  DescribeIdentityProviderCommand,
  DescribeUserPoolCommand,
  DuplicateProviderException,
  GetSigningCertificateCommand,
  ResourceNotFoundException,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { IAMClient } from '@aws-sdk/client-iam';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import type { CognitoContext } from '../cognito-context.js';
import { createProvidersRoutes } from './routes.js';

const POOL_ID = 'us-east-1_abc123';
const POOL_PATH = `/user-pools/${POOL_ID}`;
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-prov-fn';
const GOOGLE_DETAILS = {
  client_id: 'gid',
  client_secret: 'gsecret',
  authorize_scopes: 'profile email openid',
};
const OIDC_DETAILS = {
  client_id: 'oid',
  client_secret: 'osecret',
  authorize_scopes: 'openid',
  attributes_request_method: 'GET',
  oidc_issuer: 'https://issuer.example.com',
};

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const lambdaMock = mockClient(LambdaClient);
const cognito = new CognitoIdentityProviderClient({ region: 'us-east-1' });
const lambda = new LambdaClient({ region: 'us-east-1' });

function createApp(): Hono {
  const context: CognitoContext = {
    cognito: () => cognito,
    cognitoIdentity: () => ({}) as CognitoIdentityClient,
    iam: () => ({}) as IAMClient,
    lambda: () => lambda,
    wafv2: () => ({}) as WAFV2Client,
    emulatorHttp: () => ({}) as NodeHttpHandler,
    emulatorEndpoint: 'https://127.0.0.1:9297',
  };
  const app = new Hono().route('/', createProvidersRoutes(context));
  // The same mapping the API applies to every error
  app.onError((error, c) => {
    const apiError = toApiError(error);
    return c.json({ error: { code: apiError.code, message: apiError.message } }, apiError.status);
  });
  return app;
}

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await createApp().request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

function providerBody(overrides: Record<string, unknown> = {}) {
  return {
    providerType: 'Google',
    providerName: 'Google',
    providerDetails: GOOGLE_DETAILS,
    attributeMapping: { email: 'email' },
    idpIdentifiers: [],
    ...overrides,
  };
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('identity provider routes', () => {
  it('should answer 201 with the created provider', async () => {
    // Arrange
    cognitoMock.on(CreateIdentityProviderCommand).resolves({
      IdentityProvider: {
        ProviderName: 'Google',
        ProviderType: 'Google',
        ProviderDetails: GOOGLE_DETAILS,
        AttributeMapping: { username: 'sub', email: 'email' },
      },
    });

    // Act
    const response = await call(`${POOL_PATH}/identity-providers`, 'POST', providerBody());

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      identityProvider: { providerName: 'Google', attributeMapping: { username: 'sub' } },
    });
    expect(cognitoMock.commandCalls(CreateIdentityProviderCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ProviderName: 'Google',
      ProviderType: 'Google',
      ProviderDetails: GOOGLE_DETAILS,
      AttributeMapping: { email: 'email' },
      IdpIdentifiers: [],
    });
  });

  it('should create an OIDC provider with its own name and the manual endpoints', async () => {
    // Arrange
    cognitoMock.on(CreateIdentityProviderCommand).resolves({
      IdentityProvider: { ProviderName: 'lc-oidc', ProviderType: 'OIDC' },
    });
    const details = { ...OIDC_DETAILS, authorize_url: 'https://issuer.example.com/authorize' };

    // Act
    const response = await call(
      `${POOL_PATH}/identity-providers`,
      'POST',
      providerBody({
        providerType: 'OIDC',
        providerName: 'lc-oidc',
        providerDetails: details,
        idpIdentifiers: ['example.com'],
      }),
    );

    // Assert
    expect(response.status).toBe(201);
    expect(
      cognitoMock.commandCalls(CreateIdentityProviderCommand)[0]?.args[0].input.ProviderDetails,
    ).toEqual(details);
  });

  it.each([
    ['a social provider with another name', providerBody({ providerName: 'MyGoogle' })],
    [
      'a social provider without a client secret',
      providerBody({ providerDetails: { client_id: 'gid', authorize_scopes: 'openid' } }),
    ],
    [
      'a detail the form does not set',
      providerBody({ providerDetails: { ...GOOGLE_DETAILS, token_url: 'https://x.example.com' } }),
    ],
    [
      'an OIDC name with a space',
      providerBody({ providerType: 'OIDC', providerName: 'my idp', providerDetails: OIDC_DETAILS }),
    ],
    [
      'an OIDC name of two characters',
      providerBody({ providerType: 'OIDC', providerName: 'ab', providerDetails: OIDC_DETAILS }),
    ],
    [
      'an OIDC issuer over http',
      providerBody({
        providerType: 'OIDC',
        providerName: 'lc-oidc',
        providerDetails: { ...OIDC_DETAILS, oidc_issuer: 'http://issuer.example.com' },
      }),
    ],
    [
      'SAML with both a metadata file and a URL',
      providerBody({
        providerType: 'SAML',
        providerName: 'lc-saml',
        providerDetails: { MetadataFile: '<xml/>', MetadataURL: 'https://idp.example.com/m' },
      }),
    ],
    [
      'an identifier with a slash',
      providerBody({
        providerType: 'SAML',
        providerName: 'lc-saml',
        providerDetails: { MetadataFile: '<xml/>' },
        idpIdentifiers: ['a/b'],
      }),
    ],
    ['an unknown provider type', providerBody({ providerType: 'Twitter' })],
  ])('should answer 400 for %s', async (_case, body) => {
    // Act
    const response = await call(`${POOL_PATH}/identity-providers`, 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect(cognitoMock.commandCalls(CreateIdentityProviderCommand)).toHaveLength(0);
  });

  it('should answer 409 when the provider already exists', async () => {
    // Arrange
    cognitoMock.on(CreateIdentityProviderCommand).rejects(
      new DuplicateProviderException({
        message: 'Google already exists for tenant us-east-1_abc123.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await call(`${POOL_PATH}/identity-providers`, 'POST', providerBody());

    // Assert
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: { code: 'DuplicateProviderException' } });
  });

  it('should answer 404 for a provider the pool does not have', async () => {
    // Arrange
    cognitoMock.on(DescribeIdentityProviderCommand).rejects(
      new ResourceNotFoundException({
        message: 'Identity provider Nope does not exist.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await call(`${POOL_PATH}/identity-providers/Nope`);

    // Assert
    expect(response.status).toBe(404);
  });

  it('should decode a provider name with a slash from one path segment', async () => {
    // Arrange
    cognitoMock.on(DeleteIdentityProviderCommand).resolves({});

    // Act
    const response = await call(
      `${POOL_PATH}/identity-providers/${encodeURIComponent('my/oidc')}`,
      'DELETE',
    );

    // Assert
    expect(response.status).toBe(204);
    expect(cognitoMock.commandCalls(DeleteIdentityProviderCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ProviderName: 'my/oidc',
    });
  });

  it('should answer the signing certificate as PEM', async () => {
    // Arrange
    cognitoMock.on(GetSigningCertificateCommand).resolves({ Certificate: 'MIIB' });

    // Act
    const response = await call(`${POOL_PATH}/signing-certificate`);

    // Assert
    expect(response.body).toEqual({
      certificate: '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n',
    });
  });
});

describe('Lambda trigger routes', () => {
  function mockPool(): void {
    cognitoMock.on(DescribeUserPoolCommand).resolves({
      UserPool: {
        Id: POOL_ID,
        Name: 'lc-cog-prov-pool',
        LambdaConfig: {},
        MfaConfiguration: 'OFF',
      },
    });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
    lambdaMock.on(AddPermissionCommand).resolves({});
  }

  it('should answer 204 after saving a versioned pre token generation trigger', async () => {
    // Arrange
    mockPool();

    // Act
    const response = await call(`${POOL_PATH}/lambda-triggers/PreTokenGeneration`, 'PUT', {
      lambdaArn: FUNCTION_ARN,
      lambdaVersion: 'V3_0',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.LambdaConfig).toEqual({
      PreTokenGeneration: FUNCTION_ARN,
      PreTokenGenerationConfig: { LambdaArn: FUNCTION_ARN, LambdaVersion: 'V3_0' },
    });
  });

  it.each([
    ['an unknown trigger', 'PreSignIn', { lambdaArn: FUNCTION_ARN }],
    ['a custom sender without a KMS key', 'CustomEmailSender', { lambdaArn: FUNCTION_ARN }],
    [
      'a KMS key by its ID',
      'CustomEmailSender',
      { lambdaArn: FUNCTION_ARN, kmsKeyArn: '11111111-2222-3333-4444-555555555555' },
    ],
    [
      'a KMS key for a trigger that uses none',
      'PreSignUp',
      { lambdaArn: FUNCTION_ARN, kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/k' },
    ],
    ['a value that is not an ARN', 'PreSignUp', { lambdaArn: 'lc-cog-prov-fn' }],
    ['an unknown version', 'PreTokenGeneration', { lambdaArn: FUNCTION_ARN, lambdaVersion: 'V4' }],
    ['no version for pre token generation', 'PreTokenGeneration', { lambdaArn: FUNCTION_ARN }],
  ])('should answer 400 for %s', async (_case, trigger, body) => {
    // Arrange
    mockPool();

    // Act
    const response = await call(`${POOL_PATH}/lambda-triggers/${trigger}`, 'PUT', body);

    // Assert
    expect(response.status).toBe(400);
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(0);
  });

  it('should answer 404 when deleting a trigger the pool does not have', async () => {
    // Arrange
    mockPool();

    // Act
    const response = await call(`${POOL_PATH}/lambda-triggers/CustomSMSSender`, 'DELETE');

    // Assert
    expect(response.status).toBe(404);
  });
});
