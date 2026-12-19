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
import type { HttpApiDetail, HttpStage } from '../http-apis/http-api-mappers.js';
import type { RestApiDetail, RestStage } from '../rest-apis/rest-api-mappers.js';

/** An answer long enough for compression; the console's smallest useful size is far below it. */
const LONG_TEMPLATE = `{"padding": "${'x'.repeat(2000)}"}`;
const COMPRESSION_SIZE = 100;

describeLive('API settings against the emulator', () => {
  const createdHttpApiIds: string[] = [];
  const createdRestApiIds: string[] = [];

  afterAll(async () => {
    for (const id of createdHttpApiIds) {
      await app.request(`/api/apigateway/http-apis/${id}`, { method: 'DELETE' });
    }
    for (const id of createdRestApiIds) {
      await app.request(`/api/apigateway/rest-apis/${id}`, { method: 'DELETE' });
    }
  });

  it('should rename an HTTP API, turn its default endpoint off and export it', async () => {
    // Arrange
    const { api } = await readJson<{ api: HttpApiDetail }>(
      await sendJson('/api/apigateway/http-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        ipAddressType: 'ipv4',
        integrations: [
          { key: 'health', type: 'http', method: 'GET', url: 'https://127.0.0.1/health' },
        ],
        routes: [{ method: 'GET', path: '/health', integrationKey: 'health' }],
        stages: [{ name: 'dev', autoDeploy: true }],
      }),
      201,
    );
    createdHttpApiIds.push(api.id);
    const apiPath = `/api/apigateway/http-apis/${api.id}`;
    const { stage } = await readJson<{ stage: HttpStage }>(
      await app.request(`${apiPath}/stages/dev`),
      200,
    );
    const callUrl = `${stage.invokeUrl ?? ''}/health`;
    const newName = uniqueName(LIVE_NAME_PREFIX);
    const before = await invokeDeployedApi(callUrl);

    // Act
    const { api: updated } = await readJson<{ api: HttpApiDetail }>(
      await sendJson(apiPath, 'PUT', {
        name: newName,
        description: 'Renamed by Playground',
        ipAddressType: 'dualstack',
        disableExecuteApiEndpoint: true,
      }),
      200,
    );
    const whileOff = await invokeDeployedApi(callUrl);
    const { definition } = await readJson<{ definition: string }>(
      await app.request(`${apiPath}/export?outputType=YAML&stageName=dev&includeExtensions=true`),
      200,
    );
    const missingStage = await app.request(
      `${apiPath}/export?outputType=JSON&stageName=missing&includeExtensions=false`,
    );

    // Assert
    expect(before.status, before.body).not.toBe(404);
    expect(updated).toMatchObject({
      name: newName,
      description: 'Renamed by Playground',
      ipAddressType: 'dualstack',
      disableExecuteApiEndpoint: true,
    });
    expect(whileOff.status, whileOff.body).toBe(404);
    expect(definition).toContain(`title: ${newName}`);
    expect(missingStage.status).toBe(404);
  });

  it('should save REST API settings that deployed stages then follow', async () => {
    // Arrange
    const { restApi } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson('/api/apigateway/rest-apis', 'POST', {
        name: uniqueName(LIVE_NAME_PREFIX),
        endpointType: 'REGIONAL',
        ipAddressType: 'ipv4',
      }),
      201,
    );
    createdRestApiIds.push(restApi.id);
    const apiPath = `/api/apigateway/rest-apis/${restApi.id}`;
    const methodPath = `${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods/GET`;
    await expectStatus(
      await sendJson(`${apiPath}/resources/${restApi.rootResourceId ?? ''}/methods`, 'POST', {
        httpMethod: 'GET',
        integration: { type: 'mock' },
      }),
      201,
    );
    await expectStatus(
      await sendJson(`${methodPath}/integration-responses/200`, 'PUT', {
        selectionPattern: '',
        contentHandling: null,
        headerMappings: {},
        templates: { 'application/json': LONG_TEMPLATE },
      }),
      200,
    );
    const settings = {
      name: restApi.name,
      description: 'With compression',
      ipAddressType: 'ipv4',
      disableExecuteApiEndpoint: false,
      apiKeySource: 'AUTHORIZER',
      minimumCompressionSize: COMPRESSION_SIZE,
      binaryMediaTypes: ['image/png', 'application/octet-stream'],
    };

    // Act
    const { restApi: saved } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson(`${apiPath}/settings`, 'PUT', settings),
      200,
    );
    await expectStatus(
      await sendJson(`${apiPath}/deployments`, 'POST', { stageName: 'live', description: '' }),
      201,
    );
    const { stages } = await readJson<{ stages: RestStage[] }>(
      await app.request(`${apiPath}/stages`),
      200,
    );
    const invokeUrl = stages[0]?.invokeUrl ?? '';
    const compressed = await invokeDeployedApi(invokeUrl, {
      headers: { 'accept-encoding': 'gzip' },
    });
    const { restApi: closed } = await readJson<{ restApi: RestApiDetail }>(
      await sendJson(`${apiPath}/settings`, 'PUT', {
        ...settings,
        description: '',
        disableExecuteApiEndpoint: true,
        minimumCompressionSize: null,
        binaryMediaTypes: ['image/png'],
      }),
      200,
    );
    await expectStatus(
      await sendJson(`${apiPath}/deployments`, 'POST', { stageName: 'live', description: '' }),
      201,
    );
    const whileOff = await invokeDeployedApi(invokeUrl);

    // Assert
    expect(saved).toMatchObject({
      description: 'With compression',
      apiKeySource: 'AUTHORIZER',
      minimumCompressionSize: COMPRESSION_SIZE,
      binaryMediaTypes: ['image/png', 'application/octet-stream'],
    });
    expect(compressed.headers['content-encoding']).toBe('gzip');
    expect(closed).toMatchObject({
      description: null,
      disableExecuteApiEndpoint: true,
      minimumCompressionSize: null,
      binaryMediaTypes: ['image/png'],
    });
    expect(whileOff.status, whileOff.body).toBe(403);
  });
});
