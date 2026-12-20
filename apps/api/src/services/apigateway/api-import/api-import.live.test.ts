import { afterAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  app,
  expectStatus,
  invokeDeployedApi,
  LIVE_NAME_PREFIX,
  readJson,
  sendJson,
} from '../apigateway-live-helpers.js';
import type { HttpApiDetail, HttpRoute } from '../http-apis/http-api-mappers.js';
import type { RestApiDetail, RestResource, RestStage } from '../rest-apis/rest-api-mappers.js';

const STAGE = 'live';

function restDefinition(title: string): string {
  // YAML, which only the REST import reads
  return [
    'openapi: 3.0.1',
    'info:',
    `  title: ${title}`,
    "  version: '1'",
    'paths:',
    '  /pets:',
    '    get:',
    '      responses:',
    "        '200':",
    '          description: ok',
    '      x-amazon-apigateway-integration:',
    '        type: mock',
    '        requestTemplates:',
    `          application/json: '{"statusCode": 200}'`,
    '        responses:',
    '          default:',
    "            statusCode: '200'",
    '            responseTemplates:',
    `              application/json: '[{"id": 1}]'`,
    '',
  ].join('\n');
}

describeLive('API import and clone against the emulator', () => {
  const cleanups: (() => unknown)[] = [];

  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  it('should import a REST API from YAML, call it and clone it', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);

    // Act
    const { restApi, warnings } = await readJson<{ restApi: RestApiDetail; warnings: string[] }>(
      await sendJson('/api/apigateway/imports/rest', 'POST', {
        body: restDefinition(name),
        endpointType: 'REGIONAL',
        failOnWarnings: true,
      }),
      201,
    );
    cleanups.push(() =>
      app.request(`/api/apigateway/rest-apis/${restApi.id}`, { method: 'DELETE' }),
    );
    await expectStatus(
      await sendJson(`/api/apigateway/rest-apis/${restApi.id}/deployments`, 'POST', {
        stageName: STAGE,
        description: '',
      }),
      201,
    );
    const { stages } = await readJson<{ stages: RestStage[] }>(
      await app.request(`/api/apigateway/rest-apis/${restApi.id}/stages`),
      200,
    );
    const call = await invokeDeployedApi(`${stages[0]?.invokeUrl ?? ''}/pets`);
    const { restApi: clone } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name: `${name}-copy`,
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
        cloneFrom: restApi.id,
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/rest-apis/${clone.id}`, { method: 'DELETE' }));
    const { resources } = await readJson<{ resources: RestResource[] }>(
      await app.request(`/api/apigateway/rest-apis/${clone.id}/resources`),
      200,
    );
    const { stages: cloneStages } = await readJson<{ stages: RestStage[] }>(
      await app.request(`/api/apigateway/rest-apis/${clone.id}/stages`),
      200,
    );

    // Assert
    expect(restApi).toMatchObject({ name, endpointType: 'REGIONAL' });
    expect(warnings).toEqual([]);
    expect(call).toMatchObject({ status: 200, body: '[{"id": 1}]' });
    expect(
      resources.map((resource) => [
        resource.path,
        resource.methods.map((method) => method.httpMethod),
      ]),
    ).toEqual([
      ['/', []],
      ['/pets', ['GET']],
    ]);
    expect(cloneStages).toEqual([]);
  });

  it('should import an HTTP API with its routes and report what it skipped', async () => {
    // Arrange
    const name = uniqueName(LIVE_NAME_PREFIX);
    const definition = {
      openapi: '3.0.1',
      info: { title: name, version: '1' },
      paths: {
        '/orders': {
          get: { responses: { default: { description: 'ok' } } },
          post: {
            responses: { default: { description: 'ok' } },
            'x-amazon-apigateway-integration': { type: 'unknown' },
          },
        },
      },
    };

    // Act
    const { api, warnings } = await readJson<{ api: HttpApiDetail; warnings: string[] }>(
      await sendJson('/api/apigateway/imports/http', 'POST', {
        body: JSON.stringify(definition),
        failOnWarnings: false,
      }),
      201,
    );
    cleanups.push(() => app.request(`/api/apigateway/http-apis/${api.id}`, { method: 'DELETE' }));
    const { routes } = await readJson<{ routes: HttpRoute[] }>(
      await app.request(`/api/apigateway/http-apis/${api.id}/routes`),
      200,
    );
    const refused = await sendJson('/api/apigateway/imports/http', 'POST', {
      body: JSON.stringify(definition),
      failOnWarnings: true,
    });

    // Assert
    expect(api).toMatchObject({ name, protocol: 'HTTP' });
    // One for the route without an integration, one for the integration it could not create
    expect(warnings).toEqual([
      expect.stringContaining('GET /orders'),
      expect.stringContaining('POST /orders'),
    ]);
    expect(routes.map((route) => route.routeKey).sort()).toEqual(['GET /orders', 'POST /orders']);
    expect(refused.status).toBe(400);
  });
});
