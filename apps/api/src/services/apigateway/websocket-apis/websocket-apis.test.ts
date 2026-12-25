import {
  ApiGatewayV2Client,
  CreateApiCommand,
  CreateAuthorizerCommand,
  CreateDeploymentCommand,
  CreateIntegrationCommand,
  CreateIntegrationResponseCommand,
  CreateRouteCommand,
  CreateRouteResponseCommand,
  CreateStageCommand,
  DeleteAccessLogSettingsCommand,
  DeleteApiCommand,
  DeleteIntegrationCommand,
  DeleteRouteCommand,
  DeleteRouteResponseCommand,
  CreateModelCommand,
  DeleteModelCommand,
  GetApiCommand,
  GetAuthorizerCommand,
  GetIntegrationCommand,
  GetIntegrationResponsesCommand,
  GetIntegrationsCommand,
  GetRouteCommand,
  GetRouteResponsesCommand,
  GetRoutesCommand,
  GetStageCommand,
  GetStagesCommand,
  type Integration,
  type Route,
  UpdateApiCommand,
  UpdateAuthorizerCommand,
  UpdateIntegrationCommand,
  UpdateIntegrationResponseCommand,
  UpdateRouteCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createWebSocketApiRoutes } from './routes.js';
import { createWebSocketApiService } from './websocket-api-service.js';
import { createWebSocketAuthorizersService } from './websocket-authorizers-service.js';
import { createWebSocketModelsService } from './websocket-models-service.js';
import { createWebSocketStageSettingsService } from './websocket-stage-settings-service.js';

const httpMock = mockClient(ApiGatewayV2Client);
const lambdaMock = mockClient(LambdaClient);
const cloudwatchMock = mockClient(CloudWatchClient);
const context = createTestApigatewayContext();
const routes = new Hono()
  .route(
    '/websocket-apis',
    createWebSocketApiRoutes({
      apis: createWebSocketApiService(context),
      authorizers: createWebSocketAuthorizersService(context),
      models: createWebSocketModelsService(context),
      stageSettings: createWebSocketStageSettingsService(context),
    }),
  )
  .onError((error, response) => {
    const apiError = toApiError(error);
    return response.json({ error: { message: apiError.message } }, apiError.status);
  });
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:echo';
const LAMBDA_URI = `arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/${FUNCTION_ARN}/invocations`;
const NEW_API = {
  name: 'chat',
  routeSelectionExpression: '$request.body.action',
  ipAddressType: 'ipv4',
};

function send(path: string, method: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

function mockCreatedApi(): void {
  httpMock.on(CreateApiCommand).resolves({
    ApiId: 'ws1',
    Name: 'chat',
    ProtocolType: 'WEBSOCKET',
    RouteSelectionExpression: '$request.body.action',
    ApiEndpoint: 'wss://127.0.0.1:9301',
  });
  httpMock.on(CreateIntegrationCommand).resolves({ IntegrationId: 'int1' });
  httpMock.on(CreateIntegrationResponseCommand).resolves({ IntegrationResponseId: 'ir1' });
  httpMock.on(CreateRouteCommand).resolves({ RouteId: 'route1' });
  httpMock.on(CreateRouteResponseCommand).resolves({ RouteResponseId: 'rr1' });
}

beforeEach(() => {
  httpMock.reset();
  lambdaMock.reset();
  cloudwatchMock.reset();
});

describe('WebSocket APIs', () => {
  describe('when creating an API', () => {
    it('should add a two-way mock route and a deployed stage', async () => {
      // Arrange
      mockCreatedApi();

      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [
          { routeKey: 'ping', integration: { type: 'mock', responseBody: 'pong' }, twoWay: true },
        ],
        stage: { name: 'production', autoDeploy: false },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        api: { id: 'ws1', apiEndpoint: 'wss://127.0.0.1:9301' },
      });
      expect(httpMock.commandCalls(CreateApiCommand)[0]?.args[0].input).toMatchObject({
        ProtocolType: 'WEBSOCKET',
        RouteSelectionExpression: '$request.body.action',
        ApiKeySelectionExpression: '$request.header.x-api-key',
      });
      expect(httpMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationType: 'MOCK',
        RequestTemplates: { $default: '{"statusCode": 200}' },
      });
      expect(
        httpMock.commandCalls(CreateIntegrationResponseCommand)[0]?.args[0].input,
      ).toMatchObject({
        IntegrationResponseKey: '$default',
        ResponseTemplates: { $default: 'pong' },
      });
      expect(httpMock.commandCalls(CreateRouteCommand)[0]?.args[0].input).toMatchObject({
        RouteKey: 'ping',
        Target: 'integrations/int1',
        RouteResponseSelectionExpression: '$default',
      });
      expect(httpMock.commandCalls(CreateRouteResponseCommand)).toHaveLength(1);
      expect(httpMock.commandCalls(CreateStageCommand)[0]?.args[0].input).toMatchObject({
        StageName: 'production',
        AutoDeploy: false,
      });
      expect(httpMock.commandCalls(CreateDeploymentCommand)).toHaveLength(1);
    });

    it('should let API Gateway invoke the function of a Lambda route', async () => {
      // Arrange
      mockCreatedApi();
      lambdaMock.on(AddPermissionCommand).resolves({});

      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [
          {
            routeKey: '$connect',
            integration: { type: 'lambda', functionArn: FUNCTION_ARN, grantPermission: true },
            twoWay: false,
          },
        ],
        stage: null,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(httpMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationType: 'AWS_PROXY',
        IntegrationUri: LAMBDA_URI,
      });
      expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
        Principal: 'apigateway.amazonaws.com',
        SourceArn: 'arn:aws:execute-api:us-east-1:000000000000:ws1/*',
      });
      expect(httpMock.commandCalls(CreateRouteResponseCommand)).toHaveLength(0);
    });

    it('should give a Lambda route without proxy its request and response templates', async () => {
      // Arrange
      mockCreatedApi();

      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [
          {
            routeKey: 'send',
            integration: {
              type: 'lambda',
              functionArn: FUNCTION_ARN,
              grantPermission: false,
              templates: { request: '{"text": "$input.path(\'$.text\')"}', response: '' },
            },
            twoWay: true,
          },
        ],
        stage: null,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(httpMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        IntegrationType: 'AWS',
        IntegrationMethod: 'POST',
        IntegrationUri: LAMBDA_URI,
        RequestTemplates: { $default: '{"text": "$input.path(\'$.text\')"}' },
        TemplateSelectionExpression: '\\$default',
      });
      expect(httpMock.commandCalls(CreateIntegrationResponseCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        IntegrationId: 'int1',
        IntegrationResponseKey: '$default',
      });
      expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
    });

    it('should refuse a Lambda route without proxy and without a request template', async () => {
      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [
          {
            routeKey: 'send',
            integration: {
              type: 'lambda',
              functionArn: FUNCTION_ARN,
              grantPermission: false,
              templates: { request: '  ', response: '' },
            },
            twoWay: false,
          },
        ],
        stage: null,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(CreateApiCommand)).toEqual([]);
    });

    it('should delete the API when a route cannot be created', async () => {
      // Arrange
      mockCreatedApi();
      httpMock.on(CreateRouteCommand).rejects(new Error('route failed'));
      httpMock.on(DeleteApiCommand).resolves({});

      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [
          { routeKey: 'ping', integration: { type: 'mock', responseBody: 'pong' }, twoWay: false },
        ],
        stage: null,
      });

      // Assert
      expect(response.status).toBe(500);
      expect(httpMock.commandCalls(DeleteApiCommand)[0]?.args[0].input).toEqual({ ApiId: 'ws1' });
    });

    it.each([
      [{ routeKey: '$connect', twoWay: true }, '$connect and $disconnect routes'],
      [{ routeKey: '$other', twoWay: false }, 'does not start with $'],
      [{ routeKey: 'send message', twoWay: false }, 'without spaces'],
    ])('should refuse the route %o', async (route, message) => {
      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [{ ...route, integration: { type: 'mock', responseBody: 'pong' } }],
        stage: null,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(await response.text()).toContain(message);
      expect(httpMock.commandCalls(CreateApiCommand)).toHaveLength(0);
    });

    it('should refuse a mock integration on $connect', async () => {
      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routes: [
          {
            routeKey: '$connect',
            integration: { type: 'mock', responseBody: '{}' },
            twoWay: false,
          },
        ],
        stage: null,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(JSON.stringify(await response.json())).toContain('Lambda or HTTP integration');
      expect(httpMock.commandCalls(CreateApiCommand)).toEqual([]);
    });

    it('should refuse a route key used twice and a selection expression outside the body', async () => {
      // Act
      const response = await send('/websocket-apis', 'POST', {
        ...NEW_API,
        routeSelectionExpression: 'action',
        routes: [1, 2].map(() => ({
          routeKey: 'ping',
          integration: { type: 'mock', responseBody: 'pong' },
          twoWay: false,
        })),
        stage: null,
      });

      // Assert
      expect(response.status).toBe(400);
      const text = await response.text();
      expect(text).toContain('Each route key can be used once');
      expect(text).toContain('$request.body.action');
    });
  });

  describe('when listing routes', () => {
    it('should show each route with its integration and whether it answers', async () => {
      // Arrange
      httpMock.on(GetRoutesCommand).resolves({
        Items: [
          {
            RouteId: 'r2',
            RouteKey: 'ping',
            Target: 'integrations/i2',
            RouteResponseSelectionExpression: '$default',
            ModelSelectionExpression: '$default',
            RequestModels: { $default: 'Ping' },
          },
          {
            RouteId: 'r1',
            RouteKey: '$connect',
            Target: 'integrations/i1',
            AuthorizationType: 'CUSTOM',
            AuthorizerId: 'auth1',
            ApiKeyRequired: true,
          },
          { RouteId: 'r3', RouteKey: 'orphan' },
          {
            RouteId: 'r4',
            RouteKey: 'send',
            Target: 'integrations/i4',
            ModelSelectionExpression: '$request.body.kind',
            RequestModels: { text: 'TextMessage', $default: 'AnyMessage' },
          },
        ],
      });
      httpMock.on(GetIntegrationsCommand).resolves({
        Items: [
          { IntegrationId: 'i1', IntegrationType: 'AWS_PROXY', IntegrationUri: LAMBDA_URI },
          { IntegrationId: 'i2', IntegrationType: 'MOCK' },
          {
            IntegrationId: 'i4',
            IntegrationType: 'AWS',
            IntegrationUri: LAMBDA_URI,
            RequestTemplates: { $default: '{"text": "$input.body"}' },
          },
        ],
      });
      httpMock.on(GetIntegrationResponsesCommand).resolves({
        Items: [{ IntegrationResponseKey: '$default', ResponseTemplates: { $default: 'pong' } }],
      });
      httpMock
        .on(GetRouteResponsesCommand)
        .resolves({ Items: [{ RouteResponseId: 'rr1', RouteResponseKey: '$default' }] });

      // Act
      const response = await routes.request('/websocket-apis/ws1/routes');

      // Assert
      expect(await response.json()).toEqual({
        routes: [
          {
            id: 'r1',
            routeKey: '$connect',
            integration: expect.objectContaining({ type: 'lambda', functionArn: FUNCTION_ARN }),
            twoWay: false,
            authorizationType: 'CUSTOM',
            authorizerId: 'auth1',
            apiKeyRequired: true,
            modelSelectionExpression: null,
            requestModels: {},
          },
          {
            id: 'r3',
            routeKey: 'orphan',
            integration: null,
            twoWay: false,
            authorizationType: 'NONE',
            authorizerId: null,
            apiKeyRequired: false,
            modelSelectionExpression: null,
            requestModels: {},
          },
          {
            id: 'r2',
            routeKey: 'ping',
            integration: expect.objectContaining({ type: 'mock', responseBody: 'pong' }),
            twoWay: true,
            authorizationType: 'NONE',
            authorizerId: null,
            apiKeyRequired: false,
            modelSelectionExpression: null,
            requestModels: { $default: 'Ping' },
          },
          {
            id: 'r4',
            routeKey: 'send',
            integration: expect.objectContaining({
              type: 'lambda',
              functionArn: FUNCTION_ARN,
              templates: { request: '{"text": "$input.body"}', response: 'pong' },
            }),
            twoWay: false,
            authorizationType: 'NONE',
            authorizerId: null,
            apiKeyRequired: false,
            modelSelectionExpression: '$request.body.kind',
            requestModels: { text: 'TextMessage', $default: 'AnyMessage' },
          },
        ],
      });
    });
  });

  describe('when changing the API', () => {
    it('should read API keys from the authorizer when asked', async () => {
      // Arrange
      httpMock.on(UpdateApiCommand).resolves({
        ApiId: 'ws1',
        Name: 'chat',
        ProtocolType: 'WEBSOCKET',
        RouteSelectionExpression: '$request.body.action',
        ApiKeySelectionExpression: '$context.authorizer.usageIdentifierKey',
      });

      // Act
      const response = await send('/websocket-apis/ws1', 'PUT', {
        name: 'chat',
        description: '',
        routeSelectionExpression: '$request.body.action',
        apiKeySelectionExpression: '$context.authorizer.usageIdentifierKey',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        api: { apiKeySelectionExpression: '$context.authorizer.usageIdentifierKey' },
      });
      expect(httpMock.commandCalls(UpdateApiCommand)[0]?.args[0].input).toMatchObject({
        ApiKeySelectionExpression: '$context.authorizer.usageIdentifierKey',
      });
    });

    it('should refuse an API key source API Gateway does not have', async () => {
      // Act
      const response = await send('/websocket-apis/ws1', 'PUT', {
        name: 'chat',
        description: '',
        routeSelectionExpression: '$request.body.action',
        apiKeySelectionExpression: '$request.querystring.key',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(UpdateApiCommand)).toEqual([]);
    });
  });

  describe('when changing a route', () => {
    const PING_ROUTE = {
      RouteId: 'r1',
      RouteKey: 'ping',
      Target: 'integrations/old',
      RouteResponseSelectionExpression: '$default',
    };
    const HTTP_INTEGRATION: Integration = {
      IntegrationId: 'old',
      IntegrationType: 'HTTP_PROXY',
      IntegrationMethod: 'POST',
      IntegrationUri: 'https://example.com/hook',
      TimeoutInMillis: 5000,
      PassthroughBehavior: 'WHEN_NO_MATCH',
    };
    const LOADED_HTTP = {
      id: 'old',
      type: 'http',
      functionArn: null,
      method: 'POST',
      url: 'https://example.com/hook',
      responseBody: null,
      templates: null,
    };

    function mockRoute(integration: Integration, otherRoutes: Route[] = []): void {
      httpMock.on(GetRouteCommand).resolves(PING_ROUTE);
      httpMock.on(GetRoutesCommand).resolves({ Items: [PING_ROUTE, ...otherRoutes] });
      httpMock.on(GetIntegrationCommand).resolves(integration);
      httpMock.on(GetIntegrationsCommand).resolves({ Items: [integration] });
      httpMock
        .on(GetRouteResponsesCommand)
        .resolves({ Items: [{ RouteResponseId: 'rr1', RouteResponseKey: '$default' }] });
      httpMock.on(CreateIntegrationCommand).resolves({ IntegrationId: 'new' });
    }

    it('should change only the URL of an integration of the same type', async () => {
      // Arrange
      mockRoute(HTTP_INTEGRATION);

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', {
        integration: { type: 'http', method: 'POST', url: 'https://example.com/new' },
        loaded: LOADED_HTTP,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(UpdateIntegrationCommand).map((c) => c.args[0].input)).toEqual([
        { ApiId: 'ws1', IntegrationId: 'old', IntegrationUri: 'https://example.com/new' },
      ]);
      expect(httpMock.commandCalls(CreateIntegrationCommand)).toHaveLength(0);
      expect(httpMock.commandCalls(DeleteIntegrationCommand)).toHaveLength(0);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toHaveLength(0);
      expect(httpMock.commandCalls(DeleteRouteResponseCommand)).toHaveLength(0);
    });

    it('should leave the integration alone when only the answer to the client changes', async () => {
      // Arrange
      mockRoute(HTTP_INTEGRATION);

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', { twoWay: false });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(UpdateIntegrationCommand)).toHaveLength(0);
      expect(httpMock.commandCalls(CreateIntegrationCommand)).toHaveLength(0);
      expect(httpMock.commandCalls(UpdateRouteCommand).map((c) => c.args[0].input)).toEqual([
        { ApiId: 'ws1', RouteId: 'r1', RouteResponseSelectionExpression: '' },
      ]);
      expect(httpMock.commandCalls(DeleteRouteResponseCommand)[0]?.args[0].input).toMatchObject({
        RouteResponseId: 'rr1',
      });
    });

    it('should keep the other templates and responses of a Lambda integration', async () => {
      // Arrange
      mockRoute({
        IntegrationId: 'old',
        IntegrationType: 'AWS',
        IntegrationUri: LAMBDA_URI,
        CredentialsArn: 'arn:aws:iam::000000000000:role/invoke',
        TemplateSelectionExpression: '$request.body.kind',
        RequestTemplates: { $default: '{"old": 1}', image: '{"image": true}' },
      });
      httpMock.on(GetIntegrationResponsesCommand).resolves({
        Items: [
          { IntegrationResponseId: 'ir1', IntegrationResponseKey: '/4\\d\\d/' },
          {
            IntegrationResponseId: 'ir2',
            IntegrationResponseKey: '$default',
            TemplateSelectionExpression: '\\$default',
            ResponseTemplates: { $default: 'old', image: 'an image' },
          },
        ],
      });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', {
        integration: {
          type: 'lambda',
          functionArn: FUNCTION_ARN,
          grantPermission: false,
          templates: { request: '{"new": 1}', response: 'new' },
        },
      });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(UpdateIntegrationCommand).map((c) => c.args[0].input)).toEqual([
        {
          ApiId: 'ws1',
          IntegrationId: 'old',
          RequestTemplates: { $default: '{"new": 1}', image: '{"image": true}' },
        },
      ]);
      expect(
        httpMock.commandCalls(UpdateIntegrationResponseCommand).map((c) => c.args[0].input),
      ).toEqual([
        {
          ApiId: 'ws1',
          IntegrationId: 'old',
          IntegrationResponseId: 'ir2',
          TemplateSelectionExpression: '\\$default',
          ResponseTemplates: { $default: 'new', image: 'an image' },
        },
      ]);
    });

    it('should make a new integration for another type and delete the old one', async () => {
      // Arrange
      mockRoute({ IntegrationId: 'old', IntegrationType: 'AWS_PROXY', IntegrationUri: LAMBDA_URI });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', {
        integration: { type: 'http', method: 'POST', url: 'https://example.com/hook' },
        twoWay: false,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationType: 'HTTP_PROXY',
        IntegrationMethod: 'POST',
        IntegrationUri: 'https://example.com/hook',
      });
      expect(httpMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toMatchObject({
        RouteId: 'r1',
        Target: 'integrations/new',
        RouteResponseSelectionExpression: '',
      });
      expect(httpMock.commandCalls(DeleteIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationId: 'old',
      });
    });

    it('should change a copy of an integration that another route uses too', async () => {
      // Arrange
      mockRoute(HTTP_INTEGRATION, [
        { RouteId: 'r2', RouteKey: 'pong', Target: 'integrations/old' },
      ]);

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', {
        integration: { type: 'http', method: 'POST', url: 'https://example.com/new' },
      });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationUri: 'https://example.com/hook',
        TimeoutInMillis: 5000,
      });
      expect(httpMock.commandCalls(UpdateIntegrationCommand).map((c) => c.args[0].input)).toEqual([
        { ApiId: 'ws1', IntegrationId: 'new', IntegrationUri: 'https://example.com/new' },
      ]);
      expect(httpMock.commandCalls(UpdateRouteCommand).map((c) => c.args[0].input)).toEqual([
        { ApiId: 'ws1', RouteId: 'r1', Target: 'integrations/new' },
      ]);
      expect(httpMock.commandCalls(DeleteIntegrationCommand)).toHaveLength(0);
    });

    it('should refuse an integration that was changed since the dialog was opened', async () => {
      // Arrange
      mockRoute({ ...HTTP_INTEGRATION, IntegrationUri: 'https://example.com/elsewhere' });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', {
        integration: { type: 'http', method: 'POST', url: 'https://example.com/new' },
        loaded: LOADED_HTTP,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(httpMock.commandCalls(UpdateIntegrationCommand)).toHaveLength(0);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toHaveLength(0);
    });

    it('should put the integration back when the route cannot be changed', async () => {
      // Arrange
      mockRoute(HTTP_INTEGRATION);
      httpMock.on(UpdateRouteCommand).rejects(new Error('No more changes'));

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'PUT', {
        integration: { type: 'http', method: 'POST', url: 'https://example.com/new' },
        twoWay: false,
      });

      // Assert
      expect(response.status).toBe(500);
      expect(httpMock.commandCalls(UpdateIntegrationCommand)[1]?.args[0].input).toEqual({
        ApiId: 'ws1',
        IntegrationId: 'old',
        IntegrationUri: 'https://example.com/hook',
      });
      expect(httpMock.commandCalls(DeleteRouteResponseCommand)).toHaveLength(0);
    });

    it.each([
      ['delete the integration with its only route', [], 1],
      [
        'keep an integration that another route uses',
        [{ RouteId: 'r2', RouteKey: 'pong', Target: 'integrations/old' }],
        0,
      ],
    ])('should %s', async (_case, otherRoutes, deletedIntegrations) => {
      // Arrange
      mockRoute(HTTP_INTEGRATION, otherRoutes);

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1', 'DELETE', {});

      // Assert
      expect(response.status).toBe(204);
      expect(httpMock.commandCalls(DeleteRouteCommand)).toHaveLength(1);
      expect(httpMock.commandCalls(DeleteIntegrationCommand)).toHaveLength(deletedIntegrations);
    });
  });

  describe('when a setting was changed since its dialog was opened', () => {
    it('should refuse the authorization of $connect', async () => {
      // Arrange
      httpMock.on(GetRouteCommand).resolves({
        RouteId: 'r1',
        RouteKey: '$connect',
        AuthorizationType: 'AWS_IAM',
        ApiKeyRequired: false,
      });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1/authorization', 'PUT', {
        authorizationType: 'NONE',
        authorizerId: null,
        apiKeyRequired: true,
        loaded: { authorizationType: 'NONE', authorizerId: null, apiKeyRequired: false },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toHaveLength(0);
    });

    it('should refuse the request models of a route', async () => {
      // Arrange
      httpMock.on(GetRouteCommand).resolves({
        RouteId: 'r2',
        RouteKey: 'ping',
        ModelSelectionExpression: '$default',
        RequestModels: { $default: 'Other' },
      });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r2/request-models', 'PUT', {
        modelSelectionExpression: null,
        models: [],
        loaded: { modelSelectionExpression: null, requestModels: { $default: 'Ping' } },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toHaveLength(0);
    });

    it('should refuse the access logging of a stage', async () => {
      // Arrange
      httpMock.on(GetStageCommand).resolves({
        StageName: 'production',
        AccessLogSettings: {
          DestinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:elsewhere',
          Format: '$context.requestId',
        },
      });

      // Act
      const response = await send('/websocket-apis/ws1/stages/production/access-log', 'PUT', {
        destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:chat-access',
        format: '$context.requestId',
        loaded: null,
      });

      // Assert
      expect(response.status).toBe(409);
      expect(httpMock.commandCalls(UpdateStageCommand)).toHaveLength(0);
    });
  });

  describe('when authorizing connections', () => {
    it('should create a Lambda authorizer that API Gateway may invoke', async () => {
      // Arrange
      lambdaMock.on(AddPermissionCommand).resolves({});
      httpMock.on(CreateAuthorizerCommand).resolves({
        AuthorizerId: 'auth1',
        Name: 'token',
        AuthorizerType: 'REQUEST',
        AuthorizerUri: LAMBDA_URI,
        IdentitySource: ['route.request.querystring.token'],
      });

      // Act
      const response = await send('/websocket-apis/ws1/authorizers', 'POST', {
        name: 'token',
        functionArn: FUNCTION_ARN,
        grantPermission: true,
        identitySources: ['route.request.querystring.token'],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({
        authorizer: {
          id: 'auth1',
          name: 'token',
          functionArn: FUNCTION_ARN,
          identitySources: ['route.request.querystring.token'],
        },
      });
      expect(httpMock.commandCalls(CreateAuthorizerCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        Name: 'token',
        AuthorizerType: 'REQUEST',
        AuthorizerUri: LAMBDA_URI,
        IdentitySource: ['route.request.querystring.token'],
      });
      expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(1);
    });

    it.each([
      [{ identitySources: [] }, 'identitySources'],
      [{ identitySources: ['$request.header.Auth'] }, 'route.request.header'],
      [{ name: 'has space' }, 'name'],
    ])('should refuse %j', async (override, text) => {
      // Act
      const response = await send('/websocket-apis/ws1/authorizers', 'POST', {
        name: 'token',
        functionArn: FUNCTION_ARN,
        grantPermission: false,
        identitySources: ['route.request.header.Auth'],
        ...override,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(JSON.stringify(await response.json())).toContain(text);
      expect(httpMock.commandCalls(CreateAuthorizerCommand)).toEqual([]);
    });

    it('should change only the name of an authorizer', async () => {
      // Arrange
      httpMock.on(GetAuthorizerCommand).resolves({ AuthorizerId: 'auth1', Name: 'token' });
      httpMock.on(UpdateAuthorizerCommand).resolves({ AuthorizerId: 'auth1', Name: 'renamed' });

      // Act
      const response = await send('/websocket-apis/ws1/authorizers/auth1', 'PUT', {
        name: 'renamed',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(UpdateAuthorizerCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        AuthorizerId: 'auth1',
        Name: 'renamed',
        AuthorizerUri: undefined,
        IdentitySource: undefined,
      });
      expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
    });

    it('should refuse identity sources that changed since the dialog was opened', async () => {
      // Arrange
      httpMock.on(GetAuthorizerCommand).resolves({
        AuthorizerId: 'auth1',
        IdentitySource: ['route.request.header.Auth', 'route.request.header.Added'],
      });

      // Act
      const response = await send('/websocket-apis/ws1/authorizers/auth1', 'PUT', {
        identitySources: ['route.request.header.Mine'],
        loaded: { identitySources: ['route.request.header.Auth'] },
      });

      // Assert
      expect(response.status).toBe(409);
      expect(httpMock.commandCalls(UpdateAuthorizerCommand)).toHaveLength(0);
    });

    it('should save an authorizer whose function holds a stage variable', async () => {
      // Arrange
      httpMock.on(GetAuthorizerCommand).resolves({
        AuthorizerId: 'auth1',
        AuthorizerUri: LAMBDA_URI.replace(
          /[^:]+\/invocations$/,
          '${stageVariables.fn}/invocations',
        ),
      });
      httpMock.on(UpdateAuthorizerCommand).resolves({ AuthorizerId: 'auth1', Name: 'renamed' });

      // Act
      const response = await send('/websocket-apis/ws1/authorizers/auth1', 'PUT', {
        name: 'renamed',
        grantPermission: true,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
    });

    it('should clear the authorizer when $connect stops using one', async () => {
      // Arrange
      httpMock.on(GetRouteCommand).resolves({ RouteId: 'r1', RouteKey: '$connect' });
      httpMock.on(UpdateRouteCommand).resolves({});
      httpMock.on(GetRoutesCommand).resolves({ Items: [] });
      httpMock.on(GetIntegrationsCommand).resolves({ Items: [] });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1/authorization', 'PUT', {
        authorizationType: 'AWS_IAM',
        authorizerId: 'auth1',
        apiKeyRequired: true,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        RouteId: 'r1',
        AuthorizationType: 'AWS_IAM',
        AuthorizerId: '',
        ApiKeyRequired: true,
      });
    });

    it('should refuse authorization on a route other than $connect', async () => {
      // Arrange
      httpMock.on(GetRouteCommand).resolves({ RouteId: 'r2', RouteKey: 'ping' });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r2/authorization', 'PUT', {
        authorizationType: 'NONE',
        authorizerId: null,
        apiKeyRequired: false,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toEqual([]);
    });
  });

  describe('when changing stage settings', () => {
    const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:chat-access';
    const ACCESS_LOG = {
      destinationArn: LOG_GROUP_ARN,
      format: '$context.requestId $context.eventType $context.routeKey $context.status',
    };

    function mockStages(accessLog: boolean): void {
      httpMock.on(GetApiCommand).resolves({ ApiId: 'ws1', ApiEndpoint: 'wss://127.0.0.1:9301' });
      httpMock.on(GetStagesCommand).resolves({
        Items: [
          {
            StageName: 'production',
            AccessLogSettings: accessLog
              ? { DestinationArn: LOG_GROUP_ARN, Format: ACCESS_LOG.format }
              : undefined,
          },
        ],
      });
    }

    it('should turn on access logging and answer with the stages', async () => {
      // Arrange
      mockStages(true);

      // Act
      const response = await send(
        '/websocket-apis/ws1/stages/production/access-log',
        'PUT',
        ACCESS_LOG,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(UpdateStageCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        StageName: 'production',
        AccessLogSettings: { DestinationArn: LOG_GROUP_ARN, Format: ACCESS_LOG.format },
      });
      const body = (await response.json()) as { stages: { accessLog: unknown }[] };
      expect(body.stages[0]?.accessLog).toEqual(ACCESS_LOG);
    });

    it('should refuse a format without the request ID', async () => {
      // Act
      const response = await send('/websocket-apis/ws1/stages/production/access-log', 'PUT', {
        ...ACCESS_LOG,
        format: '$context.eventType',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(UpdateStageCommand)).toEqual([]);
    });

    it('should turn off access logging', async () => {
      // Arrange
      mockStages(false);

      // Act
      const response = await send(
        '/websocket-apis/ws1/stages/production/access-log',
        'DELETE',
        undefined,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(httpMock.commandCalls(DeleteAccessLogSettingsCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        StageName: 'production',
      });
      const body = (await response.json()) as { stages: { accessLog: unknown }[] };
      expect(body.stages[0]?.accessLog).toBeNull();
    });

    it('should read the WebSocket metrics of a stage', async () => {
      // Arrange
      cloudwatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          { Id: 'messageCount', Timestamps: [new Date('2026-12-19T08:30:00Z')], Values: [4] },
        ],
      });

      // Act
      const response = await routes.request(
        '/websocket-apis/ws1/stages/production/metrics?startTime=1766130000000&endTime=1766133600000&period=60',
      );

      // Assert
      expect(response.status).toBe(200);
      const query = cloudwatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
      expect(query?.MetricDataQueries?.map((item) => item.MetricStat?.Metric?.MetricName)).toEqual([
        'MessageCount',
        'IntegrationLatency',
        'ClientError',
        'ExecutionError',
        'IntegrationError',
      ]);
      expect(query?.MetricDataQueries?.[0]?.MetricStat?.Metric?.Dimensions).toEqual([
        { Name: 'ApiId', Value: 'ws1' },
        { Name: 'Stage', Value: 'production' },
      ]);
      const body = (await response.json()) as { metrics: { id: string }[] };
      expect(body.metrics.map((series) => series.id)).toContain('messageCount');
    });
  });

  describe('when checking messages against models', () => {
    it('should create a model with its schema', async () => {
      // Arrange
      httpMock.on(CreateModelCommand).resolves({
        ModelId: 'm1',
        Name: 'SendMessage',
        ContentType: 'application/json',
        Schema: '{"type":"object"}',
      });

      // Act
      const response = await send('/websocket-apis/ws1/models', 'POST', {
        name: 'SendMessage',
        description: '',
        contentType: 'application/json',
        schema: '{"type":"object"}',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(httpMock.commandCalls(CreateModelCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        Name: 'SendMessage',
        Description: undefined,
        ContentType: 'application/json',
        Schema: '{"type":"object"}',
      });
      expect(await response.json()).toEqual({
        model: {
          id: 'm1',
          name: 'SendMessage',
          description: null,
          contentType: 'application/json',
          schema: '{"type":"object"}',
        },
      });
    });

    it('should refuse a model name with a hyphen and a schema that is not an object', async () => {
      // Act
      const response = await send('/websocket-apis/ws1/models', 'POST', {
        name: 'send-message',
        description: '',
        contentType: 'application/json',
        schema: '[]',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(CreateModelCommand)).toEqual([]);
    });

    it('should check messages against one model, then pick models by expression, then stop', async () => {
      // Arrange
      httpMock.on(GetRouteCommand).resolves({ RouteId: 'r2', RouteKey: 'ping' });
      httpMock.on(GetRoutesCommand).resolves({ Items: [] });
      httpMock.on(GetIntegrationsCommand).resolves({ Items: [] });
      const path = '/websocket-apis/ws1/routes/r2/request-models';

      // Act
      const single = await send(path, 'PUT', {
        modelSelectionExpression: null,
        models: [{ key: '$default', modelName: 'Ping' }],
      });
      const selected = await send(path, 'PUT', {
        modelSelectionExpression: '$request.body.kind',
        models: [
          { key: 'text', modelName: 'TextMessage' },
          { key: '$default', modelName: 'Ping' },
        ],
      });
      const cleared = await send(path, 'PUT', { modelSelectionExpression: null, models: [] });

      // Assert
      expect([single.status, selected.status, cleared.status]).toEqual([200, 200, 200]);
      expect(httpMock.commandCalls(UpdateRouteCommand).map((call) => call.args[0].input)).toEqual([
        {
          ApiId: 'ws1',
          RouteId: 'r2',
          ModelSelectionExpression: '$default',
          RequestModels: { $default: 'Ping' },
        },
        {
          ApiId: 'ws1',
          RouteId: 'r2',
          ModelSelectionExpression: '$request.body.kind',
          RequestModels: { text: 'TextMessage', $default: 'Ping' },
        },
        { ApiId: 'ws1', RouteId: 'r2', ModelSelectionExpression: '', RequestModels: {} },
      ]);
    });

    it.each([
      [
        'a key other than $default without an expression',
        { modelSelectionExpression: null, models: [{ key: 'text', modelName: 'Ping' }] },
      ],
      [
        'a key used twice',
        {
          modelSelectionExpression: '$request.body.kind',
          models: [
            { key: 'text', modelName: 'Ping' },
            { key: 'text', modelName: 'Other' },
          ],
        },
      ],
      [
        'an expression outside the message body',
        { modelSelectionExpression: 'kind', models: [{ key: '$default', modelName: 'Ping' }] },
      ],
    ])('should refuse request models with %s', async (_case, body) => {
      // Act
      const response = await send('/websocket-apis/ws1/routes/r2/request-models', 'PUT', body);

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toEqual([]);
    });

    it('should refuse a model on $connect, whose requests carry no message', async () => {
      // Arrange
      httpMock.on(GetRouteCommand).resolves({ RouteId: 'r1', RouteKey: '$connect' });

      // Act
      const response = await send('/websocket-apis/ws1/routes/r1/request-models', 'PUT', {
        modelSelectionExpression: null,
        models: [{ key: '$default', modelName: 'Ping' }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(httpMock.commandCalls(UpdateRouteCommand)).toEqual([]);
    });

    it('should delete a model by its ID', async () => {
      // Act
      const response = await send('/websocket-apis/ws1/models/m1', 'DELETE', undefined);

      // Assert
      expect(response.status).toBe(204);
      expect(httpMock.commandCalls(DeleteModelCommand)[0]?.args[0].input).toEqual({
        ApiId: 'ws1',
        ModelId: 'm1',
      });
    });
  });
});
