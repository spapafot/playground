import {
  APIGatewayClient,
  CreateAuthorizerCommand,
  GetAuthorizerCommand,
  GetAuthorizersCommand,
  UpdateAuthorizerCommand,
} from '@aws-sdk/client-api-gateway';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import {
  type AuthorizerInput,
  authorizerPatches,
  createRestAuthorizersService,
  toRestAuthorizer,
} from './rest-authorizers-service.js';

const API_ID = 'r1s2t3u4v5';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:auth';
const LAMBDA_URI = `arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/${FUNCTION_ARN}/invocations`;
const POOL_A = 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_aaa';
const POOL_B = 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_bbb';
const POOL_C = 'arn:aws:cognito-idp:us-east-1:000000000000:userpool/us-east-1_ccc';
const TOKEN_AUTHORIZER: AuthorizerInput = {
  name: 'token-check',
  type: 'TOKEN',
  functionArn: FUNCTION_ARN,
  grantPermission: true,
  credentials: null,
  identitySource: 'method.request.header.Authorization',
  identityValidationExpression: '',
  resultTtlInSeconds: 300,
  providerArns: [],
};

const apiGatewayMock = mockClient(APIGatewayClient);
const lambdaMock = mockClient(LambdaClient);
const service = createRestAuthorizersService(createTestApigatewayContext());

beforeEach(() => {
  apiGatewayMock.reset();
  lambdaMock.reset();
});

describe('toRestAuthorizer', () => {
  it('should read the function out of the authorizer URI', () => {
    expect(
      toRestAuthorizer({ id: 'a1', name: 'n', type: 'TOKEN', authorizerUri: LAMBDA_URI }),
    ).toMatchObject({ id: 'a1', functionArn: FUNCTION_ARN, providerArns: [] });
  });
});

describe('authorizerPatches', () => {
  it('should add and remove Cognito user pools one by one', () => {
    // Act
    const operations = authorizerPatches(
      { name: 'c', type: 'COGNITO_USER_POOLS', providerARNs: [POOL_A], identitySource: 'x' },
      {
        ...TOKEN_AUTHORIZER,
        name: 'c',
        type: 'COGNITO_USER_POOLS',
        functionArn: null,
        identitySource: 'x',
        resultTtlInSeconds: 300,
        providerArns: [POOL_B],
      },
    );

    // Assert
    expect(operations).toEqual([
      { op: 'replace', path: '/authorizerResultTtlInSeconds', value: '300' },
      { op: 'add', path: '/providerARNs', value: POOL_B },
      { op: 'remove', path: '/providerARNs', value: POOL_A },
    ]);
  });

  it('should change only the settings that the input holds', () => {
    // Act
    const operations = authorizerPatches(
      {
        name: 'token-check',
        type: 'TOKEN',
        authorizerUri: LAMBDA_URI,
        authorizerCredentials: 'arn:aws:iam::000000000000:role/invoke',
        identitySource: 'method.request.header.X-Token',
        identityValidationExpression: '^Bearer',
        authorizerResultTtlInSeconds: 0,
      },
      { resultTtlInSeconds: 60 },
    );

    // Assert
    expect(operations).toEqual([
      { op: 'replace', path: '/authorizerResultTtlInSeconds', value: '60' },
    ]);
  });

  it('should keep a user pool that was added elsewhere', () => {
    // Act
    const operations = authorizerPatches(
      { name: 'c', type: 'COGNITO_USER_POOLS', providerARNs: [POOL_A, POOL_B] },
      { providerArns: [POOL_C], loaded: { providerArns: [POOL_A] } },
    );

    // Assert
    expect(operations).toEqual([
      { op: 'add', path: '/providerARNs', value: POOL_C },
      { op: 'remove', path: '/providerARNs', value: POOL_A },
    ]);
  });

  it('should clear the token validation of a request authorizer', () => {
    // Act
    const operations = authorizerPatches(
      {
        name: 'token-check',
        type: 'TOKEN',
        authorizerUri: LAMBDA_URI,
        identitySource: 'method.request.header.Authorization',
        identityValidationExpression: '^Bearer',
        authorizerResultTtlInSeconds: 300,
      },
      { ...TOKEN_AUTHORIZER, type: 'REQUEST', identityValidationExpression: '^Bearer' },
    );

    // Assert
    expect(operations).toEqual([
      { op: 'replace', path: '/type', value: 'REQUEST' },
      { op: 'replace', path: '/identityValidationExpression', value: '' },
    ]);
  });
});

describe('createAuthorizer', () => {
  it('should grant the invoke permission before creating a Lambda authorizer', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});
    apiGatewayMock.on(CreateAuthorizerCommand).resolves({ id: 'a1', authorizerUri: LAMBDA_URI });

    // Act
    const authorizer = await service.createAuthorizer(API_ID, TOKEN_AUTHORIZER);

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(1);
    expect(apiGatewayMock.commandCalls(CreateAuthorizerCommand)[0]?.args[0].input).toEqual({
      restApiId: API_ID,
      name: 'token-check',
      type: 'TOKEN',
      authorizerUri: LAMBDA_URI,
      authorizerCredentials: undefined,
      identitySource: 'method.request.header.Authorization',
      identityValidationExpression: undefined,
      authorizerResultTtlInSeconds: 300,
      providerARNs: undefined,
    });
    expect(authorizer.functionArn).toBe(FUNCTION_ARN);
  });

  it('should create no authorizer when the permission is refused', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).rejects(new Error('Function not found'));

    // Act
    const creating = service.createAuthorizer(API_ID, TOKEN_AUTHORIZER);

    // Assert
    await expect(creating).rejects.toThrow('Function not found');
    expect(apiGatewayMock.commandCalls(CreateAuthorizerCommand)).toHaveLength(0);
  });

  it('should send the user pools and no function for a Cognito authorizer', async () => {
    // Arrange
    apiGatewayMock.on(CreateAuthorizerCommand).resolves({ id: 'a2' });

    // Act
    await service.createAuthorizer(API_ID, {
      ...TOKEN_AUTHORIZER,
      type: 'COGNITO_USER_POOLS',
      functionArn: null,
      providerArns: [POOL_A],
    });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateAuthorizerCommand)[0]?.args[0].input).toMatchObject({
      type: 'COGNITO_USER_POOLS',
      authorizerUri: undefined,
      providerARNs: [POOL_A],
    });
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });
});

describe('listAuthorizers and updateAuthorizer', () => {
  it('should list the authorizers by name', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizersCommand).resolves({
      items: [
        { id: 'b', name: 'zeta' },
        { id: 'a', name: 'alpha' },
      ],
    });

    // Act
    const authorizers = await service.listAuthorizers(API_ID);

    // Assert
    expect(authorizers.map((authorizer) => authorizer.name)).toEqual(['alpha', 'zeta']);
  });

  it('should refuse identity sources that changed since the form was opened', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves({
      id: 'a1',
      type: 'REQUEST',
      authorizerUri: LAMBDA_URI,
      identitySource: 'method.request.header.A, method.request.header.Added',
    });

    // Act
    const saving = service.updateAuthorizer(API_ID, 'a1', {
      identitySource: 'method.request.header.Mine',
      loaded: { identitySource: 'method.request.header.A' },
    });

    // Assert
    await expect(saving).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
  });

  it('should refuse caching once the identity sources were removed elsewhere', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves({
      id: 'a1',
      type: 'REQUEST',
      authorizerUri: LAMBDA_URI,
      authorizerResultTtlInSeconds: 0,
    });

    // Act
    const saving = service.updateAuthorizer(API_ID, 'a1', { resultTtlInSeconds: 60 });

    // Assert
    await expect(saving).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
  });

  it('should not call UpdateAuthorizer when nothing changed', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves({
      id: 'a1',
      name: 'token-check',
      type: 'TOKEN',
      authorizerUri: LAMBDA_URI,
      identitySource: 'method.request.header.Authorization',
      authorizerResultTtlInSeconds: 300,
    });

    // Act
    await service.updateAuthorizer(API_ID, 'a1', { name: 'token-check', resultTtlInSeconds: 300 });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
  });
});
