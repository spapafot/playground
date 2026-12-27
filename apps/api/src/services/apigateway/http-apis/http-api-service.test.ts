import {
  ApiGatewayV2Client,
  CreateApiCommand,
  CreateIntegrationCommand,
  CreateRouteCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteCorsConfigurationCommand,
  DeleteRouteCommand,
  DeleteRouteSettingsCommand,
  GetApiCommand,
  GetRouteCommand,
  GetRoutesCommand,
  GetStageCommand,
  GetStagesCommand,
  GetTagsCommand,
  ReimportApiCommand,
  type Route,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateApiCommand,
  UpdateRouteCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import {
  httpApiArn,
  integrationIdFromTarget,
  mergeRouteSettings,
  splitRouteKey,
  stageInvokeUrl,
  toHttpApiSummary,
  toHttpCors,
  toHttpIntegration,
  toHttpRoute,
  toHttpStage,
  toRouteKey,
} from './http-api-mappers.js';
import { createHttpApiService } from './http-api-service.js';

const API_ID = 'a1b2c3d4e5';
const EXECUTE_API_BASE = 'https://127.0.0.1:9297/_aws/execute-api';
const API_ENDPOINT = `${EXECUTE_API_BASE}/${API_ID}`;
/** What newer emulator builds report as ApiEndpoint; it does not resolve locally. */
const AWS_HOST_ENDPOINT = `https://${API_ID}.execute-api.us-east-1.amazonaws.com`;
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler';
const CREATED_DATE = new Date('2026-11-14T10:00:00.000Z');
const API_ARN = `arn:aws:apigateway:us-east-1::/apis/${API_ID}`;

const apiGatewayMock = mockClient(ApiGatewayV2Client);
const lambdaMock = mockClient(LambdaClient);
const service = createHttpApiService(createTestApigatewayContext());

beforeEach(() => {
  apiGatewayMock.reset();
  lambdaMock.reset();
});

describe('route keys', () => {
  it('should split a route key into its method and path', () => {
    expect(splitRouteKey('GET /items/{id}')).toEqual({ method: 'GET', path: '/items/{id}' });
  });

  it('should give the $default route no method', () => {
    expect(splitRouteKey('$default')).toEqual({ method: null, path: '$default' });
  });

  it('should ignore the method when building the key of the $default route', () => {
    expect(toRouteKey({ method: 'GET', path: '$default' })).toBe('$default');
    expect(toRouteKey({ method: 'ANY', path: '/files/{proxy+}' })).toBe('ANY /files/{proxy+}');
  });

  it('should read the integration ID from a route target', () => {
    expect(integrationIdFromTarget('integrations/abc1234')).toBe('abc1234');
    expect(integrationIdFromTarget(undefined)).toBeNull();
    expect(integrationIdFromTarget('somewhere/else')).toBeNull();
  });
});

describe('toHttpRoute', () => {
  it('should map a route with an integration target', () => {
    // Arrange
    const route = {
      RouteId: 'r1',
      RouteKey: 'GET /hello',
      Target: 'integrations/i1',
      AuthorizationType: 'NONE' as const,
    };

    // Act
    const mapped = toHttpRoute(route);

    // Assert
    expect(mapped).toEqual({
      id: 'r1',
      routeKey: 'GET /hello',
      method: 'GET',
      path: '/hello',
      integrationId: 'i1',
      authorizationType: 'NONE',
      authorizerId: null,
      authorizationScopes: [],
    });
  });

  it('should map the authorizer and scopes of a JWT route', () => {
    // Act
    const mapped = toHttpRoute({
      RouteId: 'r3',
      RouteKey: 'GET /orders',
      AuthorizationType: 'JWT',
      AuthorizerId: 'a1',
      AuthorizationScopes: ['orders.read'],
    });

    // Assert
    expect(mapped).toMatchObject({
      authorizationType: 'JWT',
      authorizerId: 'a1',
      authorizationScopes: ['orders.read'],
    });
  });

  it('should map the $default route without a target', () => {
    expect(toHttpRoute({ RouteId: 'r2', RouteKey: '$default' })).toMatchObject({
      method: null,
      path: '$default',
      integrationId: null,
      authorizationType: 'NONE',
    });
  });
});

describe('toHttpIntegration', () => {
  it('should map a Lambda proxy integration with its function name', () => {
    // Arrange
    const integration = {
      IntegrationId: 'i1',
      IntegrationType: 'AWS_PROXY' as const,
      IntegrationUri: FUNCTION_ARN,
      IntegrationMethod: 'POST',
      PayloadFormatVersion: '2.0',
      TimeoutInMillis: 30000,
    };

    // Act
    const mapped = toHttpIntegration(integration);

    // Assert
    expect(mapped).toEqual({
      id: 'i1',
      kind: 'lambda',
      integrationType: 'AWS_PROXY',
      uri: FUNCTION_ARN,
      functionName: 'orders-handler',
      method: 'POST',
      payloadFormatVersion: '2.0',
      timeoutInMillis: 30000,
      description: null,
    });
  });

  it('should map an HTTP proxy integration without a function name', () => {
    expect(
      toHttpIntegration({
        IntegrationId: 'i2',
        IntegrationType: 'HTTP_PROXY',
        IntegrationUri: 'https://example.com',
        IntegrationMethod: 'ANY',
      }),
    ).toMatchObject({
      kind: 'http',
      uri: 'https://example.com',
      functionName: null,
      method: 'ANY',
    });
  });
});

describe('stage invoke URLs', () => {
  it('should answer the $default stage at the API endpoint itself', () => {
    expect(stageInvokeUrl(API_ENDPOINT, '$default')).toBe(API_ENDPOINT);
  });

  it('should answer a named stage under its name', () => {
    expect(stageInvokeUrl(API_ENDPOINT, 'dev')).toBe(`${API_ENDPOINT}/dev`);
  });

  it('should have no invoke URL without an API endpoint', () => {
    expect(stageInvokeUrl(null, 'dev')).toBeNull();
  });

  it('should map a stage with its dates, deployment and invoke URL', () => {
    // Arrange
    const stage = {
      StageName: 'dev',
      AutoDeploy: false,
      DeploymentId: 'd1',
      CreatedDate: CREATED_DATE,
      LastUpdatedDate: CREATED_DATE,
      LastDeploymentStatusMessage: '',
    };

    // Act
    const mapped = toHttpStage(stage, API_ENDPOINT);

    // Assert
    expect(mapped).toEqual({
      name: 'dev',
      autoDeploy: false,
      deploymentId: 'd1',
      description: null,
      createdDate: '2026-11-14T10:00:00.000Z',
      lastUpdatedDate: '2026-11-14T10:00:00.000Z',
      lastDeploymentStatusMessage: null,
      invokeUrl: `${API_ENDPOINT}/dev`,
      defaultRouteSettings: {
        throttlingBurstLimit: null,
        throttlingRateLimit: null,
        detailedMetricsEnabled: false,
      },
      routeSettings: [],
      accessLog: null,
    });
  });

  it('should map the access log settings of a stage', () => {
    // Act
    const mapped = toHttpStage(
      {
        StageName: 'dev',
        AccessLogSettings: {
          DestinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:access',
          Format: '$context.requestId',
        },
      },
      API_ENDPOINT,
    );

    // Assert
    expect(mapped.accessLog).toEqual({
      destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:access',
      format: '$context.requestId',
    });
  });
});

describe('createHttpApi', () => {
  const lambdaIntegration = {
    key: 'first',
    type: 'lambda' as const,
    functionArn: FUNCTION_ARN,
    grantPermission: true,
  };
  const wizardInput = {
    name: 'orders-api',
    ipAddressType: 'ipv4' as const,
    integrations: [
      lambdaIntegration,
      { key: 'second', type: 'http' as const, method: 'GET', url: 'https://example.com' },
    ],
    routes: [
      { method: 'GET', path: '/orders', integrationKey: 'first' },
      { method: 'GET', path: '/site', integrationKey: 'second' },
      { method: 'POST', path: '/orders', integrationKey: null },
    ],
    stages: [{ name: '$default', autoDeploy: true }],
  };

  function arrangeSuccessfulCreate(): void {
    apiGatewayMock
      .on(CreateApiCommand)
      .resolves({ ApiId: API_ID, Name: 'orders-api', ProtocolType: 'HTTP' });
    apiGatewayMock
      .on(CreateIntegrationCommand, { IntegrationType: 'AWS_PROXY' })
      .resolves({ IntegrationId: 'lambda1', IntegrationType: 'AWS_PROXY' });
    apiGatewayMock
      .on(CreateIntegrationCommand, { IntegrationType: 'HTTP_PROXY' })
      .resolves({ IntegrationId: 'http1', IntegrationType: 'HTTP_PROXY' });
    apiGatewayMock.on(CreateRouteCommand).resolves({ RouteId: 'r1' });
    apiGatewayMock.on(CreateStageCommand).resolves({ StageName: '$default' });
    lambdaMock.on(AddPermissionCommand).resolves({});
  }

  it('should create the API, its integrations, routes and stages', async () => {
    // Arrange
    arrangeSuccessfulCreate();

    // Act
    const api = await service.createHttpApi(wizardInput);

    // Assert
    expect(api).toMatchObject({ id: API_ID, name: 'orders-api', protocol: 'HTTP' });
    expect(apiGatewayMock.commandCalls(CreateApiCommand)[0]?.args[0].input).toEqual({
      Name: 'orders-api',
      ProtocolType: 'HTTP',
      IpAddressType: 'ipv4',
    });
    const integrationInputs = apiGatewayMock
      .commandCalls(CreateIntegrationCommand)
      .map((call) => call.args[0].input);
    expect(integrationInputs).toEqual([
      {
        ApiId: API_ID,
        IntegrationType: 'AWS_PROXY',
        IntegrationUri: FUNCTION_ARN,
        PayloadFormatVersion: '2.0',
      },
      {
        ApiId: API_ID,
        IntegrationType: 'HTTP_PROXY',
        IntegrationMethod: 'GET',
        IntegrationUri: 'https://example.com',
        PayloadFormatVersion: '1.0',
      },
    ]);
    const routeInputs = apiGatewayMock
      .commandCalls(CreateRouteCommand)
      .map((call) => call.args[0].input);
    expect(routeInputs).toEqual([
      { ApiId: API_ID, RouteKey: 'GET /orders', Target: 'integrations/lambda1' },
      { ApiId: API_ID, RouteKey: 'GET /site', Target: 'integrations/http1' },
      { ApiId: API_ID, RouteKey: 'POST /orders', Target: undefined },
    ]);
    expect(apiGatewayMock.commandCalls(CreateStageCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      StageName: '$default',
      AutoDeploy: true,
    });
  });

  it('should let API Gateway invoke the Lambda function of a Lambda integration', async () => {
    // Arrange
    arrangeSuccessfulCreate();

    // Act
    await service.createHttpApi(wizardInput);

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      FunctionName: FUNCTION_ARN,
      StatementId: `playground-apigateway-${API_ID}`,
      Principal: 'apigateway.amazonaws.com',
      SourceArn: `arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*`,
    });
  });

  it('should not touch the function when the permission is not wanted', async () => {
    // Arrange
    arrangeSuccessfulCreate();

    // Act
    await service.createHttpApi({
      ...wizardInput,
      integrations: [{ ...lambdaIntegration, grantPermission: false }],
      routes: [],
    });

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });

  it('should delete the half-built API and rethrow when a step fails', async () => {
    // Arrange
    arrangeSuccessfulCreate();
    const conflict = Object.assign(new Error('Stage already exists'), {
      name: 'ConflictException',
      $metadata: { httpStatusCode: 409 },
    });
    apiGatewayMock.on(CreateStageCommand).rejects(conflict);
    apiGatewayMock.on(DeleteApiCommand).resolves({});

    // Act
    const result = service.createHttpApi(wizardInput);

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'ConflictException' });
    expect(apiGatewayMock.commandCalls(DeleteApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
    });
  });
});

describe('updateRoute', () => {
  const currentRoute = {
    RouteId: 'r1',
    RouteKey: 'GET /hello',
    Target: 'integrations/i1',
    AuthorizationType: 'NONE' as const,
  };

  it('should attach an integration and send nothing else', async () => {
    // Arrange
    apiGatewayMock.on(UpdateRouteCommand).resolves({ ...currentRoute, Target: 'integrations/i2' });

    // Act
    const route = await service.updateRoute(API_ID, 'r1', { integrationId: 'i2' });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      RouteId: 'r1',
      Target: 'integrations/i2',
    });
    expect(route.integrationId).toBe('i2');
  });

  it('should detach an integration with an empty target, so the route stays the same', async () => {
    // Arrange
    apiGatewayMock.on(UpdateRouteCommand).resolves({ ...currentRoute, Target: '' });

    // Act
    const route = await service.updateRoute(API_ID, 'r1', { integrationId: null });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      RouteId: 'r1',
      Target: '',
    });
    expect(apiGatewayMock.commandCalls(DeleteRouteCommand)).toHaveLength(0);
    expect(route).toMatchObject({ id: 'r1', integrationId: null });
  });

  it('should keep the method that was changed elsewhere when only the path changes', async () => {
    // Arrange
    apiGatewayMock.on(GetRouteCommand).resolves({ ...currentRoute, RouteKey: 'POST /hello' });
    apiGatewayMock.on(UpdateRouteCommand).resolves({ ...currentRoute, RouteKey: 'POST /hi' });

    // Act
    await service.updateRoute(API_ID, 'r1', { path: '/hi' });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      RouteId: 'r1',
      RouteKey: 'POST /hi',
    });
  });

  it('should give a route that was $default the ANY method with its new path', async () => {
    // Arrange
    apiGatewayMock.on(GetRouteCommand).resolves({ ...currentRoute, RouteKey: '$default' });
    apiGatewayMock.on(UpdateRouteCommand).resolves({ ...currentRoute, RouteKey: 'ANY /hi' });

    // Act
    await service.updateRoute(API_ID, 'r1', { path: '/hi' });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateRouteCommand)[0]?.args[0].input.RouteKey).toBe(
      'ANY /hi',
    );
  });
});

describe('listStages', () => {
  it('should give each stage an invoke URL on the emulator, whatever ApiEndpoint says', async () => {
    // Arrange
    apiGatewayMock.on(GetApiCommand).resolves({ ApiId: API_ID, ApiEndpoint: AWS_HOST_ENDPOINT });
    apiGatewayMock.on(GetStagesCommand).resolves({
      Items: [
        { StageName: '$default', AutoDeploy: true },
        { StageName: 'prod', AutoDeploy: false },
      ],
    });

    // Act
    const stages = await service.listStages(API_ID);

    // Assert
    expect(stages.map((stage) => [stage.name, stage.autoDeploy, stage.invokeUrl])).toEqual([
      ['$default', true, API_ENDPOINT],
      ['prod', false, `${API_ENDPOINT}/prod`],
    ]);
  });

  it('should follow every page of stages', async () => {
    // Arrange
    apiGatewayMock.on(GetApiCommand).resolves({ ApiId: API_ID, ApiEndpoint: API_ENDPOINT });
    apiGatewayMock
      .on(GetStagesCommand)
      .resolvesOnce({ Items: [{ StageName: 'one' }], NextToken: 'page-2' })
      .resolvesOnce({ Items: [{ StageName: 'two' }] });

    // Act
    const stages = await service.listStages(API_ID);

    // Assert
    expect(stages.map((stage) => stage.name)).toEqual(['one', 'two']);
    expect(apiGatewayMock.commandCalls(GetStagesCommand)[1]?.args[0].input).toEqual({
      ApiId: API_ID,
      NextToken: 'page-2',
    });
  });
});

describe('toHttpApiSummary', () => {
  it('should point an HTTP API at the emulator instead of the amazonaws.com host', () => {
    // Act
    const summary = toHttpApiSummary(
      { ApiId: API_ID, Name: 'orders-api', ProtocolType: 'HTTP', ApiEndpoint: AWS_HOST_ENDPOINT },
      EXECUTE_API_BASE,
    );

    // Assert
    expect(summary.apiEndpoint).toBe(API_ENDPOINT);
  });

  it('should keep the endpoint the emulator gives a WebSocket API', () => {
    // Act
    const summary = toHttpApiSummary(
      { ApiId: API_ID, ProtocolType: 'WEBSOCKET', ApiEndpoint: 'wss://127.0.0.1:40123' },
      EXECUTE_API_BASE,
    );

    // Assert
    expect(summary.apiEndpoint).toBe('wss://127.0.0.1:40123');
  });
});

describe('toHttpCors', () => {
  it('should have no CORS configuration when the API has none', () => {
    expect(toHttpCors(undefined)).toBeNull();
  });

  it('should fill the fields the emulator leaves out', () => {
    expect(toHttpCors({ AllowOrigins: ['https://example.com'] })).toEqual({
      allowOrigins: ['https://example.com'],
      allowHeaders: [],
      allowMethods: [],
      exposeHeaders: [],
      maxAge: null,
      allowCredentials: false,
    });
  });
});

describe('route settings', () => {
  it('should list the routes with their own settings sorted by route key', () => {
    // Act
    const stage = toHttpStage(
      {
        StageName: '$default',
        DefaultRouteSettings: { ThrottlingBurstLimit: 100, ThrottlingRateLimit: 50 },
        RouteSettings: {
          'POST /orders': { DetailedMetricsEnabled: true },
          'GET /orders': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
        },
      },
      API_ENDPOINT,
    );

    // Assert
    expect(stage.defaultRouteSettings).toEqual({
      throttlingBurstLimit: 100,
      throttlingRateLimit: 50,
      detailedMetricsEnabled: false,
    });
    expect(stage.routeSettings).toEqual([
      {
        routeKey: 'GET /orders',
        throttlingBurstLimit: 10,
        throttlingRateLimit: 5,
        detailedMetricsEnabled: false,
      },
      {
        routeKey: 'POST /orders',
        throttlingBurstLimit: null,
        throttlingRateLimit: null,
        detailedMetricsEnabled: true,
      },
    ]);
  });

  const SUBJECT = 'The default route throttling of stage dev';

  it('should change one limit and keep the other one', () => {
    // Arrange
    const current = { ThrottlingBurstLimit: 200, ThrottlingRateLimit: 100 };

    // Act
    const burst = mergeRouteSettings(SUBJECT, current, { throttling: { burstLimit: 300 } });
    const rate = mergeRouteSettings(SUBJECT, current, { throttling: { rateLimit: 50 } });

    // Assert
    expect(burst).toEqual({ ThrottlingBurstLimit: 300, ThrottlingRateLimit: 100 });
    expect(rate).toEqual({ ThrottlingBurstLimit: 200, ThrottlingRateLimit: 50 });
  });

  it('should refuse one limit when throttling was turned off since the page was opened', () => {
    expect(() =>
      mergeRouteSettings(
        SUBJECT,
        { DetailedMetricsEnabled: true },
        { throttling: { burstLimit: 300 } },
      ),
    ).toThrow(/The default route throttling of stage dev changed since you opened this page/);
  });

  it('should refuse to turn throttling on over limits that were set elsewhere', () => {
    expect(() =>
      mergeRouteSettings(
        SUBJECT,
        { ThrottlingBurstLimit: 200, ThrottlingRateLimit: 100 },
        { throttling: { burstLimit: 300, rateLimit: 50 }, loaded: { throttling: false } },
      ),
    ).toThrow(/The default route throttling of stage dev changed since you opened this page/);
  });

  it('should keep the metrics flag and hidden settings when throttling changes', () => {
    // Act
    const merged = mergeRouteSettings(
      SUBJECT,
      { DetailedMetricsEnabled: true, DataTraceEnabled: true, LoggingLevel: 'INFO' },
      { throttling: { burstLimit: 200, rateLimit: 100 } },
    );

    // Assert
    expect(merged).toEqual({
      DetailedMetricsEnabled: true,
      DataTraceEnabled: true,
      LoggingLevel: 'INFO',
      ThrottlingBurstLimit: 200,
      ThrottlingRateLimit: 100,
    });
  });

  it('should keep throttling when only the metrics flag changes', () => {
    expect(
      mergeRouteSettings(
        SUBJECT,
        { ThrottlingBurstLimit: 200, ThrottlingRateLimit: 100 },
        { detailedMetricsEnabled: true },
      ),
    ).toEqual({
      ThrottlingBurstLimit: 200,
      ThrottlingRateLimit: 100,
      DetailedMetricsEnabled: true,
    });
  });

  it('should remove the limits when throttling is turned off', () => {
    expect(
      mergeRouteSettings(
        SUBJECT,
        { ThrottlingBurstLimit: 200, ThrottlingRateLimit: 100, DetailedMetricsEnabled: true },
        { throttling: null },
      ),
    ).toEqual({ DetailedMetricsEnabled: true });
  });

  it('should leave out the settings of a route that the API no longer has', async () => {
    // Arrange
    const kept = { ThrottlingBurstLimit: 7, ThrottlingRateLimit: 3 };
    apiGatewayMock.on(GetStageCommand).resolves({
      StageName: 'dev',
      RouteSettings: {
        'GET /orders': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
        'GET /items': kept,
        'GET /deleted': kept,
      },
    });
    apiGatewayMock
      .on(GetRoutesCommand)
      .resolvesOnce({ Items: [{ RouteKey: 'GET /orders' }] as Route[], NextToken: 'page-2' })
      .resolvesOnce({ Items: [{ RouteKey: 'GET /items' }] as Route[] });
    apiGatewayMock.on(UpdateStageCommand).resolves({ StageName: 'dev' });

    // Act
    await service.updateRouteSettings(API_ID, 'dev', 'GET /orders', {
      throttling: { rateLimit: 4 },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)[0]?.args[0].input.RouteSettings).toEqual(
      {
        'GET /orders': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 4 },
        'GET /items': kept,
      },
    );
  });
});

describe('CORS', () => {
  it('should create the CORS configuration of an API that has none', async () => {
    // Arrange
    apiGatewayMock.on(GetApiCommand).resolves({ ApiId: API_ID });
    apiGatewayMock.on(UpdateApiCommand).resolves({
      ApiId: API_ID,
      Name: 'orders-api',
      CorsConfiguration: { AllowOrigins: ['https://example.com'] },
    });

    // Act
    const api = await service.updateCors(API_ID, {
      allowOrigins: ['https://example.com'],
      allowMethods: ['GET', 'POST'],
      maxAge: 300,
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      CorsConfiguration: {
        AllowOrigins: ['https://example.com'],
        AllowMethods: ['GET', 'POST'],
        MaxAge: 300,
      },
    });
    expect(api.cors?.allowOrigins).toEqual(['https://example.com']);
  });

  it('should not allow an origin again that was removed elsewhere', async () => {
    // Arrange
    const stored = {
      AllowOrigins: ['https://a.example.com'],
      AllowHeaders: ['content-type'],
      AllowMethods: ['GET'],
      ExposeHeaders: ['x-request-id'],
      MaxAge: 300,
      AllowCredentials: true,
    };
    apiGatewayMock.on(GetApiCommand).resolves({ ApiId: API_ID, CorsConfiguration: stored });
    apiGatewayMock.on(UpdateApiCommand).resolves({ ApiId: API_ID });

    // Act
    await service.updateCors(API_ID, {
      allowOrigins: [
        'https://a.example.com',
        'https://removed.example.com',
        'https://b.example.com',
      ],
      loaded: { allowOrigins: ['https://a.example.com', 'https://removed.example.com'] },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      CorsConfiguration: {
        ...stored,
        AllowOrigins: ['https://a.example.com', 'https://b.example.com'],
      },
    });
  });

  it('should clear the CORS configuration', async () => {
    // Arrange
    apiGatewayMock.on(DeleteCorsConfigurationCommand).resolves({});

    // Act
    await service.deleteCors(API_ID);

    // Assert
    expect(apiGatewayMock.commandCalls(DeleteCorsConfigurationCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
    });
  });
});

describe('reimportApi', () => {
  it('should send the definition and return the warnings the emulator reports', async () => {
    // Arrange
    const warning = 'No integration defined for route POST /plain';
    apiGatewayMock.on(ReimportApiCommand).resolves({
      ApiId: API_ID,
      Name: 'imported-api',
      Warnings: [warning],
    });

    // Act
    const result = await service.reimportApi(API_ID, '{"openapi":"3.0.1"}', true);

    // Assert
    expect(apiGatewayMock.commandCalls(ReimportApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      Body: '{"openapi":"3.0.1"}',
      FailOnWarnings: true,
    });
    expect(result.api).toMatchObject({
      id: API_ID,
      name: 'imported-api',
      apiEndpoint: API_ENDPOINT,
    });
    expect(result.warnings).toEqual([warning]);
  });
});

describe('stage settings', () => {
  const currentStage = {
    StageName: 'dev',
    AutoDeploy: true,
    DefaultRouteSettings: { DetailedMetricsEnabled: true },
    RouteSettings: {
      'GET /orders': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
      'POST /orders': { DetailedMetricsEnabled: true, LoggingLevel: 'ERROR' as const },
    },
  };
  /** The routes that the settings of the stage belong to. */
  const stageRoutes = Object.keys(currentStage.RouteSettings).map((routeKey): Route => ({
    RouteKey: routeKey,
    ApiKeyRequired: false,
  }));

  it('should read one stage with its settings', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves(currentStage);

    // Act
    const stage = await service.getStage(API_ID, 'dev');

    // Assert
    expect(stage).toMatchObject({ name: 'dev', invokeUrl: `${API_ENDPOINT}/dev` });
    expect(stage.routeSettings.map((entry) => entry.routeKey)).toEqual([
      'GET /orders',
      'POST /orders',
    ]);
  });

  it('should merge default route throttling into the current default settings', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves(currentStage);
    apiGatewayMock.on(UpdateStageCommand).resolves(currentStage);

    // Act
    await service.updateDefaultRouteSettings(API_ID, 'dev', {
      throttling: { burstLimit: 2000, rateLimit: 1000 },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      StageName: 'dev',
      DefaultRouteSettings: {
        DetailedMetricsEnabled: true,
        ThrottlingBurstLimit: 2000,
        ThrottlingRateLimit: 1000,
      },
    });
  });

  it('should keep the rate limit that was changed elsewhere when a route gets a new burst limit', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves(currentStage);
    apiGatewayMock.on(GetRoutesCommand).resolves({ Items: stageRoutes });
    apiGatewayMock.on(UpdateStageCommand).resolves(currentStage);

    // Act
    await service.updateRouteSettings(API_ID, 'dev', 'GET /orders', {
      throttling: { burstLimit: 20 },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)[0]?.args[0].input.RouteSettings).toEqual(
      {
        ...currentStage.RouteSettings,
        'GET /orders': { ThrottlingBurstLimit: 20, ThrottlingRateLimit: 5 },
      },
    );
  });

  it('should answer 409 and save nothing for one limit of a route without its settings', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({ StageName: 'dev' });

    // Act
    const save = service.updateRouteSettings(API_ID, 'dev', 'GET /orders', {
      throttling: { rateLimit: 20 },
    });

    // Assert
    await expect(save).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)).toHaveLength(0);
  });

  it('should send every route setting when one route changes', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves(currentStage);
    apiGatewayMock.on(GetRoutesCommand).resolves({ Items: stageRoutes });
    apiGatewayMock.on(UpdateStageCommand).resolves(currentStage);

    // Act
    await service.updateRouteSettings(API_ID, 'dev', 'POST /orders', {
      throttling: { burstLimit: 20, rateLimit: 10 },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      StageName: 'dev',
      RouteSettings: {
        'GET /orders': { ThrottlingBurstLimit: 10, ThrottlingRateLimit: 5 },
        'POST /orders': {
          DetailedMetricsEnabled: true,
          LoggingLevel: 'ERROR',
          ThrottlingBurstLimit: 20,
          ThrottlingRateLimit: 10,
        },
      },
    });
  });

  it('should add settings for a route that had none', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({ StageName: 'dev' });
    apiGatewayMock.on(UpdateStageCommand).resolves({ StageName: 'dev' });

    // Act
    await service.updateRouteSettings(API_ID, 'dev', '$default', { detailedMetricsEnabled: true });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)[0]?.args[0].input.RouteSettings).toEqual(
      { $default: { DetailedMetricsEnabled: true } },
    );
  });

  it('should delete the settings of one route', async () => {
    // Arrange
    apiGatewayMock.on(DeleteRouteSettingsCommand).resolves({});

    // Act
    await service.deleteRouteSettings(API_ID, 'dev', 'GET /orders');

    // Assert
    expect(apiGatewayMock.commandCalls(DeleteRouteSettingsCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      StageName: 'dev',
      RouteKey: 'GET /orders',
    });
  });
});

describe('HTTP API tags', () => {
  it('should build the HTTP API ARN without an account ID', () => {
    expect(httpApiArn('us-east-1', API_ID)).toBe(API_ARN);
  });

  it('should read the tags of the API by its ARN', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({ Tags: { env: 'dev', empty: '' } });

    // Act
    const tags = await service.getTags(API_ID);

    // Assert
    expect(tags).toEqual({ env: 'dev', empty: '' });
    expect(apiGatewayMock.commandCalls(GetTagsCommand)[0]?.args[0].input).toEqual({
      ResourceArn: API_ARN,
    });
  });

  it('should untag removed keys and tag new or changed ones', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({ Tags: { env: 'dev', team: 'core' } });
    apiGatewayMock.on(UntagResourceCommand).resolves({});
    apiGatewayMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags(API_ID, { env: 'prod', owner: 'me' });

    // Assert
    expect(apiGatewayMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: API_ARN,
      TagKeys: ['team'],
    });
    expect(apiGatewayMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: API_ARN,
      Tags: { env: 'prod', owner: 'me' },
    });
  });

  it('should save only the change to the opened tags, setting before removing', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({
      Tags: { env: 'dev', team: 'core', owner: 'changed-elsewhere', added: 'elsewhere' },
    });
    apiGatewayMock.on(TagResourceCommand).rejects(new Error('Refused'));

    // Act
    const save = service.setTags(
      API_ID,
      { env: 'prod', owner: 'me' },
      { env: 'dev', team: 'core', owner: 'me' },
    );

    // Assert
    await expect(save).rejects.toThrow('Refused');
    expect(apiGatewayMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: API_ARN,
      Tags: { env: 'prod' },
    });
    expect(apiGatewayMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
  });

  it('should only untag when every tag is removed', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({ Tags: { env: 'dev' } });
    apiGatewayMock.on(UntagResourceCommand).resolves({});

    // Act
    await service.setTags(API_ID, {});

    // Assert
    expect(apiGatewayMock.commandCalls(UntagResourceCommand)).toHaveLength(1);
    expect(apiGatewayMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });
});
