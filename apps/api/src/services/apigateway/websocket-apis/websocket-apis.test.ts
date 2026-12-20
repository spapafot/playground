import {
  ApiGatewayV2Client,
  CreateApiCommand,
  CreateDeploymentCommand,
  CreateIntegrationCommand,
  CreateIntegrationResponseCommand,
  CreateRouteCommand,
  CreateRouteResponseCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteIntegrationCommand,
  DeleteRouteResponseCommand,
  GetIntegrationResponsesCommand,
  GetIntegrationsCommand,
  GetRouteResponsesCommand,
  GetRoutesCommand,
  UpdateRouteCommand,
} from '@aws-sdk/client-apigatewayv2';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createWebSocketApiRoutes } from './routes.js';
import { createWebSocketApiService } from './websocket-api-service.js';

const httpMock = mockClient(ApiGatewayV2Client);
const lambdaMock = mockClient(LambdaClient);
const routes = new Hono().route(
  '/websocket-apis',
  createWebSocketApiRoutes(createWebSocketApiService(createTestApigatewayContext())),
);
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
  httpMock.on(CreateRouteCommand).resolves({ RouteId: 'route1' });
}

beforeEach(() => {
  httpMock.reset();
  lambdaMock.reset();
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
          },
          { RouteId: 'r1', RouteKey: '$connect', Target: 'integrations/i1' },
          { RouteId: 'r3', RouteKey: 'orphan' },
        ],
      });
      httpMock.on(GetIntegrationsCommand).resolves({
        Items: [
          { IntegrationId: 'i1', IntegrationType: 'AWS_PROXY', IntegrationUri: LAMBDA_URI },
          { IntegrationId: 'i2', IntegrationType: 'MOCK' },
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
          },
          { id: 'r3', routeKey: 'orphan', integration: null, twoWay: false },
          {
            id: 'r2',
            routeKey: 'ping',
            integration: expect.objectContaining({ type: 'mock', responseBody: 'pong' }),
            twoWay: true,
          },
        ],
      });
    });
  });

  describe('when changing a route', () => {
    it('should attach the new integration, stop answering and delete the old integration', async () => {
      // Arrange
      httpMock.on(GetRoutesCommand).resolves({
        Items: [
          {
            RouteId: 'r1',
            RouteKey: 'ping',
            Target: 'integrations/old',
            RouteResponseSelectionExpression: '$default',
          },
        ],
      });
      httpMock
        .on(GetIntegrationsCommand)
        .resolves({ Items: [{ IntegrationId: 'old', IntegrationType: 'HTTP_PROXY' }] });
      httpMock
        .on(GetRouteResponsesCommand)
        .resolves({ Items: [{ RouteResponseId: 'rr1', RouteResponseKey: '$default' }] });
      httpMock.on(CreateIntegrationCommand).resolves({ IntegrationId: 'new' });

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
      expect(httpMock.commandCalls(DeleteRouteResponseCommand)[0]?.args[0].input).toMatchObject({
        RouteResponseId: 'rr1',
      });
      expect(httpMock.commandCalls(DeleteIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationId: 'old',
      });
    });
  });
});
