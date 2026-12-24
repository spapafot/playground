import {
  CreateRestApiCommand,
  DeleteRestApiCommand,
  GetRestApiCommand,
  UpdateRestApiCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateApiCommand,
  CreateIntegrationCommand,
  CreateRouteCommand,
  DeleteApiCommand,
  GetApiCommand,
  GetRouteCommand,
  UpdateApiCommand,
} from '@aws-sdk/client-apigatewayv2';
import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  expectStatus,
  httpSdkClient,
  LIVE_NAME_PREFIX,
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
});
