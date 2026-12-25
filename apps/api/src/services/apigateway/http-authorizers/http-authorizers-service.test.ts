import {
  ApiGatewayV2Client,
  CreateAuthorizerCommand,
  GetAuthorizerCommand,
  GetAuthorizersCommand,
  GetRouteCommand,
  UpdateAuthorizerCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createHttpAuthorizersService, toHttpAuthorizer } from './http-authorizers-service.js';
import {
  createHttpAuthorizerRoutes,
  createRouteAuthorizationRoutes,
  HTTP_AUTHORIZERS_BASE_PATH,
  HTTP_ROUTE_AUTHORIZATION_PATH,
} from './routes.js';

const API_ID = 'a1b2c3d4e5';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:check-token';
const FUNCTION_URI = `arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/${FUNCTION_ARN}/invocations`;
const ISSUER = 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_abc';
const apiGatewayMock = mockClient(ApiGatewayV2Client);
const lambdaMock = mockClient(LambdaClient);
const service = createHttpAuthorizersService(createTestApigatewayContext());

const LAMBDA_INPUT = {
  type: 'REQUEST' as const,
  name: 'check-token',
  functionArn: FUNCTION_ARN,
  grantPermission: true,
  payloadFormatVersion: '2.0' as const,
  simpleResponses: true,
  identitySources: ['$request.header.Authorization'],
  resultTtlInSeconds: 300,
};

beforeEach(() => {
  apiGatewayMock.reset();
  lambdaMock.reset();
});

const routes = new Hono()
  .route(HTTP_AUTHORIZERS_BASE_PATH, createHttpAuthorizerRoutes(service))
  .route(HTTP_ROUTE_AUTHORIZATION_PATH, createRouteAuthorizationRoutes(service));

function sendJson(path: string, method: string, body: unknown) {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('toHttpAuthorizer', () => {
  it('should read the function from a Lambda authorizer URI', () => {
    // Act
    const authorizer = toHttpAuthorizer({
      AuthorizerId: 'au1',
      Name: 'check-token',
      AuthorizerType: 'REQUEST',
      AuthorizerUri: FUNCTION_URI,
      AuthorizerPayloadFormatVersion: '2.0',
      EnableSimpleResponses: true,
      IdentitySource: ['$request.header.Authorization'],
    });

    // Assert
    expect(authorizer).toEqual({
      id: 'au1',
      name: 'check-token',
      type: 'REQUEST',
      identitySources: ['$request.header.Authorization'],
      issuer: null,
      audiences: [],
      functionArn: FUNCTION_ARN,
      payloadFormatVersion: '2.0',
      simpleResponses: true,
      resultTtlInSeconds: 0,
    });
  });
});

describe('HTTP API authorizers', () => {
  it('should list the authorizers by name', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizersCommand).resolves({
      Items: [
        { AuthorizerId: 'b', Name: 'zeta', AuthorizerType: 'JWT' },
        { AuthorizerId: 'a', Name: 'alpha', AuthorizerType: 'JWT' },
      ],
    });

    // Act
    const authorizers = await service.listAuthorizers(API_ID);

    // Assert
    expect(authorizers.map((authorizer) => authorizer.name)).toEqual(['alpha', 'zeta']);
  });

  it('should create a JWT authorizer from the issuer and audiences', async () => {
    // Arrange
    apiGatewayMock.on(CreateAuthorizerCommand).resolves({ AuthorizerId: 'au1' });

    // Act
    await service.createAuthorizer(API_ID, {
      type: 'JWT',
      name: 'cognito',
      identitySource: '$request.header.Authorization',
      issuer: ISSUER,
      audiences: ['client1'],
    });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateAuthorizerCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      Name: 'cognito',
      AuthorizerType: 'JWT',
      IdentitySource: ['$request.header.Authorization'],
      JwtConfiguration: { Issuer: ISSUER, Audience: ['client1'] },
    });
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });

  it('should grant the invoke permission and create a Lambda authorizer', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});
    apiGatewayMock.on(CreateAuthorizerCommand).resolves({ AuthorizerId: 'au1' });

    // Act
    await service.createAuthorizer(API_ID, LAMBDA_INPUT);

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      FunctionName: FUNCTION_ARN,
      Principal: 'apigateway.amazonaws.com',
      SourceArn: `arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*`,
    });
    expect(apiGatewayMock.commandCalls(CreateAuthorizerCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      Name: 'check-token',
      AuthorizerType: 'REQUEST',
      AuthorizerUri: FUNCTION_URI,
      AuthorizerPayloadFormatVersion: '2.0',
      EnableSimpleResponses: true,
      IdentitySource: ['$request.header.Authorization'],
      AuthorizerResultTtlInSeconds: 300,
    });
  });

  it('should refuse caching without an identity source', async () => {
    // Act
    const response = await sendJson(`/http-apis/${API_ID}/authorizers`, 'POST', {
      ...LAMBDA_INPUT,
      identitySources: [],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(apiGatewayMock.commandCalls(CreateAuthorizerCommand)).toHaveLength(0);
  });

  it('should refuse simple responses with payload format 1.0', async () => {
    // Act
    const response = await sendJson(`/http-apis/${API_ID}/authorizers`, 'POST', {
      ...LAMBDA_INPUT,
      payloadFormatVersion: '1.0',
    });

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('updateAuthorizer', () => {
  const JWT_AUTHORIZER = {
    AuthorizerId: 'au1',
    Name: 'cognito',
    AuthorizerType: 'JWT' as const,
    JwtConfiguration: { Issuer: ISSUER, Audience: ['client1', 'client2'] },
  };
  const LAMBDA_AUTHORIZER = {
    AuthorizerId: 'au1',
    Name: 'check-token',
    AuthorizerType: 'REQUEST' as const,
    AuthorizerUri: FUNCTION_URI,
    IdentitySource: ['$request.header.Authorization'],
  };

  function save(body: unknown) {
    return sendJson(`/http-apis/${API_ID}/authorizers/au1`, 'PUT', body);
  }

  it('should send only the setting that changed', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves(LAMBDA_AUTHORIZER);
    apiGatewayMock.on(UpdateAuthorizerCommand).resolves(LAMBDA_AUTHORIZER);

    // Act
    const response = await save({ resultTtlInSeconds: 60 });

    // Assert
    expect(response.status).toBe(200);
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      AuthorizerId: 'au1',
      AuthorizerResultTtlInSeconds: 60,
    });
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });

  it('should keep the issuer and an audience that was added elsewhere', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves(JWT_AUTHORIZER);
    apiGatewayMock.on(UpdateAuthorizerCommand).resolves(JWT_AUTHORIZER);

    // Act
    await save({ audiences: ['client1', 'client3'], loaded: { audiences: ['client1'] } });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      AuthorizerId: 'au1',
      JwtConfiguration: { Issuer: ISSUER, Audience: ['client1', 'client2', 'client3'] },
    });
  });

  it('should refuse identity sources that changed since the form was opened', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves(LAMBDA_AUTHORIZER);

    // Act
    const saving = service.updateAuthorizer(API_ID, 'au1', {
      identitySources: ['$request.header.Mine'],
      loaded: { identitySources: ['$request.header.Old'] },
    });

    // Assert
    await expect(saving).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      message: expect.stringContaining('The identity sources'),
    });
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
  });

  it('should refuse caching once the identity sources were removed elsewhere', async () => {
    // Arrange
    apiGatewayMock.on(GetAuthorizerCommand).resolves({ ...LAMBDA_AUTHORIZER, IdentitySource: [] });

    // Act
    const saving = service.updateAuthorizer(API_ID, 'au1', { resultTtlInSeconds: 60 });

    // Assert
    await expect(saving).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
  });

  it('should refuse to clear the identity sources once caching was turned on elsewhere', async () => {
    // Arrange
    apiGatewayMock
      .on(GetAuthorizerCommand)
      .resolves({ ...LAMBDA_AUTHORIZER, AuthorizerResultTtlInSeconds: 60 });

    // Act
    const saving = service.updateAuthorizer(API_ID, 'au1', {
      identitySources: [],
      loaded: { identitySources: LAMBDA_AUTHORIZER.IdentitySource },
    });

    // Assert
    await expect(saving).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      message: expect.stringContaining('The caching'),
    });
    expect(apiGatewayMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
  });

  it('should grant the permission again to the stored function', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});
    apiGatewayMock.on(GetAuthorizerCommand).resolves(LAMBDA_AUTHORIZER);
    apiGatewayMock.on(UpdateAuthorizerCommand).resolves(LAMBDA_AUTHORIZER);

    // Act
    await save({ grantPermission: true });

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      FunctionName: FUNCTION_ARN,
    });
  });
});

describe('route authorization', () => {
  beforeEach(() => {
    apiGatewayMock.on(GetRouteCommand).resolves({
      RouteId: 'r1',
      RouteKey: 'GET /orders',
      AuthorizationType: 'AWS_IAM',
    });
  });

  it('should refuse to open a route that was protected since the dialog was opened', async () => {
    // Act
    const saving = service.setRouteAuthorization(API_ID, 'r1', {
      authorizationType: 'NONE',
      authorizerId: null,
      scopes: [],
      loaded: { authorizationType: 'JWT', authorizerId: 'au1', scopes: ['orders.read'] },
    });

    // Assert
    await expect(saving).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)).toHaveLength(0);
  });

  it('should clear the authorizer and scopes of a route that needs none', async () => {
    // Arrange
    apiGatewayMock.on(UpdateRouteCommand).resolves({ RouteId: 'r1', RouteKey: 'GET /orders' });

    // Act
    await service.setRouteAuthorization(API_ID, 'r1', {
      authorizationType: 'NONE',
      authorizerId: 'au1',
      scopes: ['orders.read'],
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      RouteId: 'r1',
      AuthorizationType: 'NONE',
      AuthorizerId: '',
      AuthorizationScopes: [],
    });
  });

  it('should attach a JWT authorizer with scopes', async () => {
    // Arrange
    apiGatewayMock.on(UpdateRouteCommand).resolves({ RouteId: 'r1', RouteKey: 'GET /orders' });

    // Act
    await service.setRouteAuthorization(API_ID, 'r1', {
      authorizationType: 'JWT',
      authorizerId: 'au1',
      scopes: ['orders.read'],
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toMatchObject({
      AuthorizationType: 'JWT',
      AuthorizerId: 'au1',
      AuthorizationScopes: ['orders.read'],
    });
  });

  it('should refuse a Lambda authorization without an authorizer', async () => {
    // Act
    const response = await sendJson(`/http-apis/${API_ID}/routes/r1/authorization`, 'PUT', {
      authorizationType: 'CUSTOM',
      authorizerId: null,
      scopes: [],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)).toHaveLength(0);
  });
});
