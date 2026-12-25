import {
  APIGatewayClient,
  GetRestApiCommand,
  UpdateRestApiCommand,
} from '@aws-sdk/client-api-gateway';
import {
  ApiGatewayV2Client,
  ExportApiCommand,
  UpdateApiCommand,
} from '@aws-sdk/client-apigatewayv2';
import { mockClient } from 'aws-sdk-client-mock';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { toRestApiDetail } from '../rest-apis/rest-api-mappers.js';
import { createApiSettingsService, restApiSettingsPatches } from './api-settings-service.js';
import { createApiSettingsRoutes } from './routes.js';

const API_ID = 'a1b2c3d4e5';
const httpMock = mockClient(ApiGatewayV2Client);
const restMock = mockClient(APIGatewayClient);
const service = createApiSettingsService(createTestApigatewayContext());
const routes = new Hono().route('/', createApiSettingsRoutes(service));

const currentRestApi = toRestApiDetail({
  id: API_ID,
  name: 'orders',
  description: 'Orders',
  apiKeySource: 'HEADER',
  endpointConfiguration: { types: ['REGIONAL'], ipAddressType: 'ipv4' },
  binaryMediaTypes: ['image/png'],
});

const unchangedInput = {
  name: 'orders',
  description: 'Orders',
  ipAddressType: 'ipv4' as const,
  disableExecuteApiEndpoint: false,
  apiKeySource: 'HEADER' as const,
  minimumCompressionSize: null,
  binaryMediaTypes: ['image/png'],
};

beforeEach(() => {
  httpMock.reset();
  restMock.reset();
});

describe('restApiSettingsPatches', () => {
  it('should send nothing when nothing changed', () => {
    expect(restApiSettingsPatches(currentRestApi, unchangedInput)).toEqual([]);
  });

  it('should replace changed values and add and remove media types one at a time', () => {
    // Act
    const patches = restApiSettingsPatches(currentRestApi, {
      ...unchangedInput,
      description: '',
      disableExecuteApiEndpoint: true,
      minimumCompressionSize: 1024,
      binaryMediaTypes: ['application/octet-stream'],
    });

    // Assert
    expect(patches).toEqual([
      { op: 'replace', path: '/description', value: '' },
      { op: 'replace', path: '/disableExecuteApiEndpoint', value: 'true' },
      { op: 'replace', path: '/minimumCompressionSize', value: '1024' },
      { op: 'remove', path: '/binaryMediaTypes/image~1png' },
      { op: 'add', path: '/binaryMediaTypes/application~1octet-stream' },
    ]);
  });

  it('should change only the settings that the input holds', () => {
    // Act
    const patches = restApiSettingsPatches(
      { ...currentRestApi, disableExecuteApiEndpoint: true, minimumCompressionSize: 512 },
      {
        binaryMediaTypes: ['application/pdf'],
        loaded: { binaryMediaTypes: [] },
      },
    );

    // Assert
    expect(patches).toEqual([{ op: 'add', path: '/binaryMediaTypes/application~1pdf' }]);
  });

  it('should turn compression off with an empty value', () => {
    // Act
    const patches = restApiSettingsPatches(
      { ...currentRestApi, minimumCompressionSize: 0 },
      unchangedInput,
    );

    // Assert
    expect(patches).toEqual([{ op: 'replace', path: '/minimumCompressionSize', value: '' }]);
  });
});

describe('API settings routes', () => {
  it('should update an HTTP API and clear its description', async () => {
    // Arrange
    httpMock.on(UpdateApiCommand).resolves({ ApiId: API_ID, Name: 'renamed' });

    // Act
    const response = await routes.request(`/http-apis/${API_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'renamed',
        description: '',
        ipAddressType: 'dualstack',
        disableExecuteApiEndpoint: true,
      }),
    });

    // Assert
    expect(response.status).toBe(200);
    expect(httpMock.commandCalls(UpdateApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      Name: 'renamed',
      Description: '',
      IpAddressType: 'dualstack',
      DisableExecuteApiEndpoint: true,
    });
  });

  it('should leave the default endpoint of an HTTP API alone when only the name changes', async () => {
    // Arrange
    httpMock.on(UpdateApiCommand).resolves({ ApiId: API_ID, Name: 'renamed' });

    // Act
    const response = await routes.request(`/http-apis/${API_ID}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'renamed' }),
    });

    // Assert
    expect(response.status).toBe(200);
    expect(httpMock.commandCalls(UpdateApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      Name: 'renamed',
    });
  });

  it('should export a stage of an HTTP API as YAML text', async () => {
    // Arrange
    const yaml = 'openapi: 3.0.1\n';
    // The SDK hands out a byte array with a transformToString helper
    const body = Object.assign(new TextEncoder().encode(yaml), { transformToString: () => yaml });
    httpMock.on(ExportApiCommand).resolves({ body });

    // Act
    const response = await routes.request(
      `/http-apis/${API_ID}/export?outputType=YAML&stageName=dev&includeExtensions=false`,
    );

    // Assert
    expect(await response.json()).toEqual({ definition: 'openapi: 3.0.1\n' });
    expect(httpMock.commandCalls(ExportApiCommand)[0]?.args[0].input).toEqual({
      ApiId: API_ID,
      Specification: 'OAS30',
      OutputType: 'YAML',
      StageName: 'dev',
      IncludeExtensions: false,
    });
  });

  it('should skip UpdateRestApi when the settings did not change', async () => {
    // Arrange
    restMock.on(GetRestApiCommand).resolves({
      id: API_ID,
      name: 'orders',
      description: 'Orders',
      apiKeySource: 'HEADER',
      endpointConfiguration: { types: ['REGIONAL'], ipAddressType: 'ipv4' },
      binaryMediaTypes: ['image/png'],
    });

    // Act
    const response = await routes.request(`/rest-apis/${API_ID}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(unchangedInput),
    });

    // Assert
    expect(response.status).toBe(200);
    expect(restMock.commandCalls(UpdateRestApiCommand)).toHaveLength(0);
  });

  it('should refuse a media type without a slash', async () => {
    // Act
    const response = await routes.request(`/rest-apis/${API_ID}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...unchangedInput, binaryMediaTypes: ['png'] }),
    });

    // Assert
    expect(response.status).toBe(400);
  });
});
