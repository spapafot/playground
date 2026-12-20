import {
  APIGatewayClient,
  CreateRestApiCommand,
  ImportRestApiCommand,
} from '@aws-sdk/client-api-gateway';
import { ApiGatewayV2Client, ImportApiCommand } from '@aws-sdk/client-apigatewayv2';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createRestApiService } from '../rest-apis/rest-api-service.js';
import { createApiImportService } from './api-import-service.js';
import { createApiImportRoutes } from './routes.js';

const restMock = mockClient(APIGatewayClient);
const httpMock = mockClient(ApiGatewayV2Client);
const context = createTestApigatewayContext();
const routes = new Hono().route('/imports', createApiImportRoutes(createApiImportService(context)));
const YAML_DEFINITION = 'openapi: 3.0.1\ninfo:\n  title: shop\n  version: "1"\npaths: {}\n';

function post(path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    routes.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  restMock.reset();
  httpMock.reset();
});

describe('API import', () => {
  it('should import a REST API from YAML with its endpoint type and warnings', async () => {
    // Arrange
    restMock.on(ImportRestApiCommand).resolves({
      id: 'r1',
      name: 'shop',
      warnings: ["Unknown integration type 'bogus' for 'GET /x'. Ignoring."],
    });

    // Act
    const response = await post('/imports/rest', {
      body: YAML_DEFINITION,
      endpointType: 'REGIONAL',
      failOnWarnings: false,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      restApi: { id: 'r1', name: 'shop' },
      warnings: ["Unknown integration type 'bogus' for 'GET /x'. Ignoring."],
    });
    const input = restMock.commandCalls(ImportRestApiCommand)[0]?.args[0].input;
    expect(new TextDecoder().decode(input?.body as Uint8Array)).toBe(YAML_DEFINITION.trim());
    expect(input).toMatchObject({
      failOnWarnings: false,
      parameters: { endpointConfigurationTypes: 'REGIONAL' },
    });
  });

  it('should import an HTTP API from JSON and refuse YAML', async () => {
    // Arrange
    httpMock.on(ImportApiCommand).resolves({ ApiId: 'h1', Name: 'orders', ProtocolType: 'HTTP' });
    const json = '{"openapi":"3.0.1","info":{"title":"orders","version":"1"},"paths":{}}';

    // Act
    const refused = await post('/imports/http', { body: YAML_DEFINITION, failOnWarnings: true });
    const imported = await post('/imports/http', { body: json, failOnWarnings: true });

    // Assert
    expect(refused.status).toBe(400);
    expect(imported.status).toBe(201);
    expect(await imported.json()).toMatchObject({
      api: { id: 'h1', name: 'orders' },
      warnings: [],
    });
    expect(httpMock.commandCalls(ImportApiCommand)[0]?.args[0].input).toEqual({
      Body: json,
      FailOnWarnings: true,
    });
  });

  it('should refuse an empty definition', async () => {
    // Act
    const response = await post('/imports/rest', {
      body: '  ',
      endpointType: 'EDGE',
      failOnWarnings: false,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(restMock.commandCalls(ImportRestApiCommand)).toHaveLength(0);
  });

  it('should clone a REST API when the create names one', async () => {
    // Arrange
    restMock.on(CreateRestApiCommand).resolves({ id: 'r2', name: 'copy' });
    const service = createRestApiService(context);

    // Act
    await service.createRestApi({
      name: 'copy',
      endpointType: 'REGIONAL',
      ipAddressType: 'ipv4',
      cloneFrom: 'r1',
    });

    // Assert
    expect(restMock.commandCalls(CreateRestApiCommand)[0]?.args[0].input).toMatchObject({
      name: 'copy',
      cloneFrom: 'r1',
    });
  });
});
