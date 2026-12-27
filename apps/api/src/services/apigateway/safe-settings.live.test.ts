import {
  CreateApiKeyCommand,
  CreateDeploymentCommand,
  CreateModelCommand,
  CreateRestApiCommand,
  CreateUsagePlanCommand,
  DeleteApiKeyCommand,
  DeleteRestApiCommand,
  DeleteUsagePlanCommand,
  GetApiKeyCommand,
  GetMethodCommand,
  GetModelCommand,
  GetResourcesCommand,
  GetRestApiCommand,
  GetStageCommand,
  GetTagsCommand,
  GetUsagePlanCommand,
  PutIntegrationCommand,
  PutMethodCommand,
  TagResourceCommand,
  UpdateApiKeyCommand,
  UpdateIntegrationResponseCommand,
  UpdateRestApiCommand,
  UpdateStageCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiCommand,
  CreateIntegrationCommand,
  CreateRouteCommand,
  CreateStageCommand,
  DeleteApiCommand,
  DeleteRouteCommand,
  GetApiCommand,
  GetRouteCommand,
  GetStageCommand as GetHttpStageCommand,
  GetTagsCommand as GetHttpTagsCommand,
  TagResourceCommand as TagHttpResourceCommand,
  UpdateApiCommand,
  UpdateStageCommand as UpdateHttpStageCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  app,
  expectStatus,
  httpSdkClient,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  restSdkClient,
  sendJson,
} from './apigateway-live-helpers.js';

const API = '/api/apigateway';

/** Each test changes a setting elsewhere, and then saves another one through the route. */
describeLive('API settings that keep a change made elsewhere, against the emulator', () => {
  const cleanups: (() => unknown)[] = [];

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  async function createHttpApi(settings: object = {}): Promise<string> {
    const client = httpSdkClient();
    const { ApiId = '' } = await client.send(
      new CreateApiCommand({
        Name: uniqueName(LIVE_NAME_PREFIX),
        ProtocolType: 'HTTP',
        ...settings,
      }),
    );
    cleanups.push(() => client.send(new DeleteApiCommand({ ApiId })));
    return ApiId;
  }

  async function createRestApi(settings: object = {}): Promise<string> {
    const client = restSdkClient();
    const { id: restApiId = '' } = await client.send(
      new CreateRestApiCommand({ name: uniqueName(LIVE_NAME_PREFIX), ...settings }),
    );
    cleanups.push(() => client.send(new DeleteRestApiCommand({ restApiId })));
    return restApiId;
  }

  /** A REST API with a mock method, deployed to the stage "live". */
  async function createRestStage(variables: Record<string, string> = {}) {
    const client = restSdkClient();
    const restApiId = await createRestApi();
    const { items = [] } = await client.send(new GetResourcesCommand({ restApiId }));
    const method = { restApiId, resourceId: items[0]?.id, httpMethod: 'GET' };
    await client.send(new PutMethodCommand({ ...method, authorizationType: 'NONE' }));
    await client.send(new PutIntegrationCommand({ ...method, type: 'MOCK' }));
    const stage = { restApiId, stageName: 'live' };
    await client.send(new CreateDeploymentCommand({ ...stage, variables }));
    return stage;
  }

  it('should keep the default endpoint of an HTTP API off when the name changes', async () => {
    // Arrange
    const client = httpSdkClient();
    const ApiId = await createHttpApi({ Description: 'Orders', Version: '7' });
    await client.send(new UpdateApiCommand({ ApiId, DisableExecuteApiEndpoint: true }));
    const read = () => client.send(new GetApiCommand({ ApiId }));
    const before = await read();

    // Act
    await expectStatus(
      await sendJson(`${API}/http-apis/${ApiId}`, 'PUT', { name: 'lc-apigw-renamed' }),
      200,
    );

    // Assert
    const after = await read();
    expect(before.DisableExecuteApiEndpoint).toBe(true);
    expect(after).toEqual({ ...before, Name: 'lc-apigw-renamed', $metadata: after.$metadata });
  });

  it('should keep the CORS settings of an HTTP API that did not change', async () => {
    // Arrange
    const client = httpSdkClient();
    const stored = {
      AllowOrigins: ['https://a.example.com'],
      AllowHeaders: ['content-type'],
      AllowMethods: ['GET'],
      ExposeHeaders: ['x-request-id'],
      MaxAge: 300,
      AllowCredentials: true,
    };
    const ApiId = await createHttpApi({ CorsConfiguration: stored });

    // Act
    await expectStatus(
      await sendJson(`${API}/http-apis/${ApiId}/cors`, 'PUT', {
        allowOrigins: [
          'https://a.example.com',
          'https://removed.example.com',
          'https://b.example.com',
        ],
        loaded: { allowOrigins: ['https://a.example.com', 'https://removed.example.com'] },
      }),
      200,
    );

    // Assert
    const { CorsConfiguration } = await client.send(new GetApiCommand({ ApiId }));
    expect(CorsConfiguration).toEqual({
      ...stored,
      AllowOrigins: ['https://a.example.com', 'https://b.example.com'],
    });
  });

  it('should change one throttling limit of an HTTP stage and of a route, and keep the other', async () => {
    // Arrange
    const client = httpSdkClient();
    const ApiId = await createHttpApi();
    // The settings of a stage can only name routes that the API has
    const routeIds: Record<string, string | undefined> = {};
    for (const RouteKey of ['GET /a', 'GET /b', 'GET /c']) {
      const { RouteId } = await client.send(new CreateRouteCommand({ ApiId, RouteKey }));
      routeIds[RouteKey] = RouteId;
    }
    const stage = { ApiId, StageName: 'live' };
    const other = { ThrottlingBurstLimit: 7, ThrottlingRateLimit: 3 };
    await client.send(
      new CreateStageCommand({
        ...stage,
        StageVariables: { env: 'live' },
        DefaultRouteSettings: {
          DetailedMetricsEnabled: true,
          ThrottlingBurstLimit: 200,
          ThrottlingRateLimit: 100,
        },
        RouteSettings: {
          'GET /a': { ...other, DetailedMetricsEnabled: true },
          'GET /b': other,
          'GET /c': other,
        },
      }),
    );
    const stageUrl = `${API}/http-apis/${ApiId}/stages/live`;
    const saveDefault = (throttling: object | null) =>
      sendJson(`${stageUrl}/default-route-settings`, 'PUT', { throttling });
    const read = async () => {
      const { DefaultRouteSettings, RouteSettings, StageVariables } = await client.send(
        new GetHttpStageCommand(stage),
      );
      return { DefaultRouteSettings, RouteSettings, StageVariables };
    };
    // Changed elsewhere while the page is open
    await client.send(
      new UpdateHttpStageCommand({
        ...stage,
        DefaultRouteSettings: {
          DetailedMetricsEnabled: true,
          ThrottlingBurstLimit: 200,
          ThrottlingRateLimit: 50.5,
        },
      }),
    );

    // Act
    await expectStatus(await saveDefault({ burstLimit: 300 }), 200);
    await expectStatus(
      await sendJson(`${stageUrl}/route-settings`, 'PUT', {
        routeKey: 'GET /a',
        throttling: { rateLimit: 4 },
      }),
      200,
    );
    const changed = await read();
    await expectStatus(await saveDefault(null), 200);
    const off = await read();
    const refused = await saveDefault({ burstLimit: 400 });
    // A deleted route leaves its settings behind, which must not stop the next save
    await client.send(new DeleteRouteCommand({ ApiId, RouteId: routeIds['GET /c'] }));
    const withDeletedRoute = await read();
    await expectStatus(
      await sendJson(`${stageUrl}/route-settings`, 'PUT', {
        routeKey: 'GET /b',
        throttling: { rateLimit: 5 },
      }),
      200,
    );

    // Assert
    expect(changed).toEqual({
      StageVariables: { env: 'live' },
      DefaultRouteSettings: {
        DetailedMetricsEnabled: true,
        ThrottlingBurstLimit: 300,
        ThrottlingRateLimit: 50.5,
      },
      RouteSettings: {
        'GET /a': {
          DetailedMetricsEnabled: true,
          ThrottlingBurstLimit: 7,
          ThrottlingRateLimit: 4,
        },
        'GET /b': other,
        'GET /c': other,
      },
    });
    expect(off).toEqual({ ...changed, DefaultRouteSettings: { DetailedMetricsEnabled: true } });
    await expectStatus(refused, 409);
    expect(withDeletedRoute).toEqual(off);
    expect(await read()).toEqual({
      ...off,
      RouteSettings: {
        'GET /a': changed.RouteSettings?.['GET /a'],
        'GET /b': { ...other, ThrottlingRateLimit: 5 },
      },
    });
  });

  it('should keep the ID, name and authorization of an HTTP route without its integration', async () => {
    // Arrange
    const client = httpSdkClient();
    const ApiId = await createHttpApi();
    const { IntegrationId } = await client.send(
      new CreateIntegrationCommand({
        ApiId,
        IntegrationType: 'HTTP_PROXY',
        IntegrationMethod: 'GET',
        IntegrationUri: 'https://example.com',
        PayloadFormatVersion: '1.0',
      }),
    );
    const { RouteId } = await client.send(
      new CreateRouteCommand({
        ApiId,
        RouteKey: 'GET /orders',
        OperationName: 'ListOrders',
        AuthorizationType: 'AWS_IAM',
        Target: `integrations/${IntegrationId}`,
      }),
    );
    const read = () => client.send(new GetRouteCommand({ ApiId, RouteId }));
    const before = await read();
    const save = (input: object) =>
      sendJson(`${API}/http-apis/${ApiId}/routes/${RouteId}`, 'PATCH', input);

    // Act
    await expectStatus(await save({ path: '/orders/{id}' }), 200);
    const moved = await read();
    await expectStatus(await save({ integrationId: null }), 200);
    const detached = await read();

    // Assert
    expect(moved).toEqual({
      ...before,
      RouteKey: 'GET /orders/{id}',
      $metadata: moved.$metadata,
    });
    expect(detached.Target ?? '').toBe('');
    expect(detached).toMatchObject({
      RouteId,
      RouteKey: 'GET /orders/{id}',
      OperationName: 'ListOrders',
      AuthorizationType: 'AWS_IAM',
    });
  });

  it('should keep the REST API settings and media types that were changed elsewhere', async () => {
    // Arrange
    const client = restSdkClient();
    const restApiId = await createRestApi({
      version: '3',
      binaryMediaTypes: ['image/png'],
      minimumCompressionSize: 100,
    });
    await client.send(
      new UpdateRestApiCommand({
        restApiId,
        patchOperations: [
          { op: 'replace', path: '/disableExecuteApiEndpoint', value: 'true' },
          { op: 'add', path: '/binaryMediaTypes/image~1gif' },
        ],
      }),
    );
    const read = () => client.send(new GetRestApiCommand({ restApiId }));
    const before = await read();

    // Act
    await expectStatus(
      await sendJson(`${API}/rest-apis/${restApiId}/settings`, 'PUT', {
        description: 'Orders',
        binaryMediaTypes: ['application/pdf'],
        loaded: { binaryMediaTypes: ['image/png'] },
      }),
      200,
    );

    // Assert
    const after = await read();
    expect(before.disableExecuteApiEndpoint).toBe(true);
    expect({ ...after, binaryMediaTypes: after.binaryMediaTypes?.sort() }).toEqual({
      ...before,
      description: 'Orders',
      binaryMediaTypes: ['application/pdf', 'image/gif'],
      $metadata: after.$metadata,
    });
  });

  it('should keep an API key disabled when its description changes', async () => {
    // Arrange
    const client = restSdkClient();
    const { id: apiKey = '' } = await client.send(
      new CreateApiKeyCommand({
        name: uniqueName(LIVE_NAME_PREFIX),
        customerId: 'customer-7',
        enabled: true,
      }),
    );
    cleanups.push(() => client.send(new DeleteApiKeyCommand({ apiKey })));
    await client.send(
      new UpdateApiKeyCommand({
        apiKey,
        patchOperations: [{ op: 'replace', path: '/enabled', value: 'false' }],
      }),
    );
    const read = () => client.send(new GetApiKeyCommand({ apiKey, includeValue: true }));
    const before = await read();

    // Act
    await expectStatus(
      await sendJson(`${API}/api-keys/${apiKey}`, 'PUT', { description: 'Mobile app' }),
      200,
    );

    // Assert
    const after = await read();
    expect(before.enabled).toBe(false);
    expect(after).toEqual({
      ...before,
      description: 'Mobile app',
      lastUpdatedDate: after.lastUpdatedDate,
      $metadata: after.$metadata,
    });
  });

  it('should keep the quota offset and the other limit of a usage plan', async () => {
    // Arrange
    const client = restSdkClient();
    const { id: usagePlanId = '' } = await client.send(
      new CreateUsagePlanCommand({
        name: uniqueName(LIVE_NAME_PREFIX),
        throttle: { rateLimit: 5, burstLimit: 3 },
        quota: { limit: 100, period: 'WEEK', offset: 2 },
      }),
    );
    cleanups.push(() => client.send(new DeleteUsagePlanCommand({ usagePlanId })));
    const read = () => client.send(new GetUsagePlanCommand({ usagePlanId }));
    const before = await read();

    // Act
    await expectStatus(
      await sendJson(`${API}/usage-plans/${usagePlanId}`, 'PUT', {
        throttle: { rateLimit: 7 },
        quota: { limit: 200 },
      }),
      200,
    );

    // Assert
    const after = await read();
    expect(after).toEqual({
      ...before,
      throttle: { rateLimit: 7, burstLimit: 3 },
      quota: { limit: 200, period: 'WEEK', offset: 2 },
      $metadata: after.$metadata,
    });
  });

  it('should keep everything else of a REST stage when a setting, a variable or the canary changes', async () => {
    // Arrange
    const client = restSdkClient();
    const stage = await createRestStage({ backend: 'a', color: 'blue' });
    await client.send(
      new UpdateStageCommand({
        ...stage,
        patchOperations: [
          { op: 'replace', path: '/description', value: 'Live' },
          { op: 'replace', path: '/*/*/throttling/rateLimit', value: '20' },
          { op: 'replace', path: '/*/*/throttling/burstLimit', value: '10' },
          { op: 'replace', path: '/*/*/caching/ttlInSeconds', value: '30' },
          { op: 'replace', path: '/~1/GET/throttling/rateLimit', value: '2' },
          { op: 'replace', path: '/canarySettings/percentTraffic', value: '10' },
          { op: 'replace', path: '/canarySettings/useStageCache', value: 'true' },
          { op: 'replace', path: '/canarySettings/stageVariableOverrides/color', value: 'red' },
        ],
      }),
    );
    const read = () => client.send(new GetStageCommand(stage));
    const before = await read();
    const stageUrl = `${API}/rest-apis/${stage.restApiId}/stages/live`;

    // Act
    await expectStatus(
      await sendJson(`${stageUrl}/settings`, 'PUT', { throttling: { burstLimit: 15 } }),
      200,
    );
    await expectStatus(
      await sendJson(`${stageUrl}/variables`, 'PUT', { variables: { color: null, size: 'large' } }),
      200,
    );
    await expectStatus(
      await sendJson(`${stageUrl}/canary`, 'PUT', {
        stageVariableOverrides: { backend: 'b' },
      }),
      200,
    );

    // Assert
    const after = await read();
    expect(after).toEqual({
      ...before,
      methodSettings: {
        ...before.methodSettings,
        '*/*': { ...before.methodSettings?.['*/*'], throttlingBurstLimit: 15 },
      },
      variables: { backend: 'a', size: 'large' },
      canarySettings: {
        ...before.canarySettings,
        stageVariableOverrides: { color: 'red', backend: 'b' },
      },
      lastUpdatedDate: after.lastUpdatedDate,
      $metadata: after.$metadata,
    });
    expect(Object.keys(before.methodSettings ?? {})).toHaveLength(2);
  });

  it('should not make a canary again that was deleted since the page was opened', async () => {
    // Arrange
    const stage = await createRestStage();

    // Act
    const response = await sendJson(
      `${API}/rest-apis/${stage.restApiId}/stages/live/canary`,
      'PUT',
      { percentTraffic: 20 },
    );

    // Assert
    await expectStatus(response, 409);
    const { canarySettings } = await restSdkClient().send(new GetStageCommand(stage));
    expect(canarySettings).toBeUndefined();
  });

  it('should keep the schema of a model when its description changes', async () => {
    // Arrange
    const client = restSdkClient();
    const restApiId = await createRestApi();
    const model = { restApiId, modelName: 'Pet' };
    await client.send(
      new CreateModelCommand({
        restApiId,
        name: 'Pet',
        description: 'One pet',
        contentType: 'application/json',
        // The page shows it indented
        schema: '{"type":"object","required":["id"]}',
      }),
    );
    const before = await client.send(new GetModelCommand(model));

    // Act
    await expectStatus(
      await sendJson(`${API}/rest-apis/${restApiId}/models/Pet`, 'PUT', { description: 'A pet' }),
      200,
    );

    // Assert
    const after = await client.send(new GetModelCommand(model));
    expect(after).toEqual({ ...before, description: 'A pet', $metadata: after.$metadata });
  });

  it('should start from the stored CORS settings of a resource and refuse to widen newer ones', async () => {
    // Arrange
    const client = restSdkClient();
    const { restApiId } = await createRestStage();
    const { items = [] } = await client.send(new GetResourcesCommand({ restApiId }));
    const resourceId = items[0]?.id;
    const corsUrl = `${API}/rest-apis/${restApiId}/resources/${resourceId}/cors`;
    const settings = {
      methods: ['GET'],
      allowHeaders: 'Content-Type',
      allowOrigin: '*',
      exposeHeaders: 'X-Request-Id',
      maxAge: 600,
      allowCredentials: false,
    };
    const readCors = async () =>
      (await readJson<{ cors: unknown }>(await app.request(corsUrl), 200)).cors;
    const withoutCors = await readCors();
    await expectStatus(
      await sendJson(corsUrl, 'POST', { ...settings, gatewayResponses: [], loaded: null }),
      200,
    );
    const options = { restApiId, resourceId, httpMethod: 'OPTIONS' };
    const readOptions = () => client.send(new GetMethodCommand(options));
    const originPath = '/responseParameters/method.response.header.Access-Control-Allow-Origin';
    await client.send(
      new UpdateIntegrationResponseCommand({
        ...options,
        statusCode: '200',
        patchOperations: [{ op: 'replace', path: originPath, value: "'https://a.example.com'" }],
      }),
    );
    const before = await readOptions();

    // Act
    const refused = await sendJson(corsUrl, 'POST', {
      ...settings,
      maxAge: 60,
      gatewayResponses: [],
      loaded: settings,
    });
    const afterRefusal = await readOptions();
    const stored = { ...settings, allowOrigin: 'https://a.example.com' };
    const loaded = await readCors();
    await expectStatus(
      await sendJson(corsUrl, 'POST', {
        ...stored,
        exposeHeaders: '',
        gatewayResponses: [],
        loaded,
      }),
      200,
    );

    // Assert
    expect(withoutCors).toBeNull();
    await expectStatus(refused, 409);
    expect(afterRefusal).toEqual({ ...before, $metadata: afterRefusal.$metadata });
    expect(loaded).toEqual(stored);
    expect(await readCors()).toEqual({ ...stored, exposeHeaders: '' });
  });

  it('should answer the preflight of an ANY method with the methods it stands for', async () => {
    // Arrange
    const client = restSdkClient();
    const restApiId = await createRestApi();
    const { items = [] } = await client.send(new GetResourcesCommand({ restApiId }));
    const resourceId = items[0]?.id;
    const anyMethod = { restApiId, resourceId, httpMethod: 'ANY' };
    await client.send(new PutMethodCommand({ ...anyMethod, authorizationType: 'NONE' }));
    await client.send(
      new PutIntegrationCommand({
        ...anyMethod,
        type: 'MOCK',
        requestTemplates: { 'application/json': '{"statusCode": 200}' },
      }),
    );
    const corsUrl = `${API}/rest-apis/${restApiId}/resources/${resourceId}/cors`;
    const everyMethod = ['DELETE', 'GET', 'HEAD', 'PATCH', 'POST', 'PUT'];
    const settings = {
      methods: everyMethod,
      allowHeaders: 'Content-Type',
      allowOrigin: 'https://a.example.com',
      exposeHeaders: '',
      maxAge: 600,
      allowCredentials: false,
    };
    const save = (input: object) =>
      sendJson(corsUrl, 'POST', { ...settings, gatewayResponses: [], ...input });
    const readCors = async () =>
      (await readJson<{ cors: unknown }>(await app.request(corsUrl), 200)).cors;
    const preflight = async () => {
      await client.send(new CreateDeploymentCommand({ restApiId, stageName: 'live' }));
      const { stages } = await readJson<{ stages: { invokeUrl: string }[] }>(
        await app.request(`${API}/rest-apis/${restApiId}/stages`),
        200,
      );
      const invokeUrl = stages[0]?.invokeUrl ?? '';
      const headers = { Origin: settings.allowOrigin, 'Access-Control-Request-Method': 'PUT' };
      return {
        options: await invokeDeployedApi(invokeUrl, { method: 'OPTIONS', headers }),
        put: await invokeDeployedApi(invokeUrl, { method: 'PUT', headers }),
      };
    };

    // Act
    await expectStatus(await save({}), 200);
    const first = await preflight();
    // As Playground wrote it before: a browser takes ANY for a method of that name
    const methodsPath = '/responseParameters/method.response.header.Access-Control-Allow-Methods';
    await client.send(
      new UpdateIntegrationResponseCommand({
        restApiId,
        resourceId,
        httpMethod: 'OPTIONS',
        statusCode: '200',
        patchOperations: [{ op: 'replace', path: methodsPath, value: "'ANY,OPTIONS'" }],
      }),
    );
    const loaded = await readCors();
    await expectStatus(await save({ maxAge: 60, loaded }), 200);
    const second = await preflight();

    // Assert
    const allowed = 'DELETE,GET,HEAD,OPTIONS,PATCH,POST,PUT';
    expect(first.options.status, first.options.body).toBe(200);
    expect(first.options.headers['access-control-allow-methods']).toBe(allowed);
    expect(first.put.status, first.put.body).toBe(200);
    expect(first.put.headers['access-control-allow-origin']).toBe(settings.allowOrigin);
    expect(loaded).toEqual(settings);
    expect(second.options.headers['access-control-allow-methods']).toBe(allowed);
    expect(second.options.headers['access-control-max-age']).toBe('60');
  });

  it('should keep a tag that was added elsewhere to an HTTP API, a REST API and an API key', async () => {
    // Arrange
    const client = restSdkClient();
    const loaded = { team: 'web', stage: 'test' };
    const restApiId = await createRestApi({ tags: loaded });
    const httpApiId = await createHttpApi({ Tags: loaded });
    const { id: apiKey = '' } = await client.send(
      new CreateApiKeyCommand({ name: uniqueName(LIVE_NAME_PREFIX), tags: loaded }),
    );
    cleanups.push(() => client.send(new DeleteApiKeyCommand({ apiKey })));
    // The two versions of API Gateway take only the ARNs of their own resources
    const http = httpSdkClient();
    const arnOf = (path: string) => `arn:aws:apigateway:us-east-1::/${path}`;
    const resources = [
      { route: `rest-apis/${restApiId}`, resourceArn: arnOf(`restapis/${restApiId}`) },
      { route: `api-keys/${apiKey}`, resourceArn: arnOf(`apikeys/${apiKey}`) },
    ].map(({ route, resourceArn }) => ({
      route,
      add: () => client.send(new TagResourceCommand({ resourceArn, tags: { owner: 'ops' } })),
      read: async () => (await client.send(new GetTagsCommand({ resourceArn }))).tags,
    }));
    const ResourceArn = arnOf(`apis/${httpApiId}`);
    const httpApi = {
      route: `http-apis/${httpApiId}`,
      add: () => http.send(new TagHttpResourceCommand({ ResourceArn, Tags: { owner: 'ops' } })),
      read: async () => (await http.send(new GetHttpTagsCommand({ ResourceArn }))).Tags,
    };

    for (const { route, add, read } of [...resources, httpApi]) {
      await add();

      // Act
      await expectStatus(
        await sendJson(`${API}/${route}/tags`, 'PUT', { tags: { team: 'shop' }, loaded }),
        204,
      );

      // Assert
      expect(await read(), route).toEqual({ team: 'shop', owner: 'ops' });
    }
  });
});
