import {
  APIGatewayClient,
  GetGatewayResponseCommand,
  GetMethodCommand,
  GetResourceCommand,
  PutGatewayResponseCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  UpdateMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import {
  createRestCorsService,
  type EnableCorsInput,
  preflightCorsHeaders,
} from './rest-cors-service.js';

const API_ID = 'r1s2t3u4v5';
const RESOURCE_ID = 'res1';
const CORS: EnableCorsInput = {
  gatewayResponses: [],
  methods: ['GET'],
  allowHeaders: 'Content-Type',
  allowOrigin: '*',
  exposeHeaders: '',
  maxAge: null,
  allowCredentials: false,
};

const apiGatewayMock = mockClient(APIGatewayClient);
const service = createRestCorsService(createTestApigatewayContext());

beforeEach(() => apiGatewayMock.reset());

describe('preflightCorsHeaders', () => {
  it('should quote the values and always allow OPTIONS', () => {
    expect(
      preflightCorsHeaders({ ...CORS, maxAge: 600, exposeHeaders: 'X-Id', allowCredentials: true }),
    ).toEqual({
      'Access-Control-Allow-Headers': "'Content-Type'",
      'Access-Control-Allow-Methods': "'GET,OPTIONS'",
      'Access-Control-Allow-Origin': "'*'",
      'Access-Control-Expose-Headers': "'X-Id'",
      'Access-Control-Allow-Credentials': "'true'",
      'Access-Control-Max-Age': "'600'",
    });
  });
});

describe('enableCors', () => {
  it('should create a mock OPTIONS method and add the origin to GET', async () => {
    // Arrange
    apiGatewayMock.on(GetResourceCommand).resolves({ resourceMethods: { GET: {} } });
    apiGatewayMock
      .on(GetMethodCommand, { httpMethod: 'OPTIONS' })
      .resolves({ httpMethod: 'OPTIONS', methodIntegration: { type: 'MOCK' } });
    apiGatewayMock.on(GetMethodCommand, { httpMethod: 'GET' }).resolves({
      httpMethod: 'GET',
      methodResponses: { '200': { statusCode: '200' } },
      methodIntegration: {
        type: 'MOCK',
        integrationResponses: {
          '200': { statusCode: '200', responseTemplates: { 'application/json': '{}' } },
        },
      },
    });

    // Act
    const result = await service.enableCors(API_ID, RESOURCE_ID, CORS);

    // Assert
    expect(result).toEqual({ updatedMethods: ['OPTIONS', 'GET'], proxyMethods: [] });
    expect(apiGatewayMock.commandCalls(PutMethodCommand)[0]?.args[0].input).toMatchObject({
      httpMethod: 'OPTIONS',
      authorizationType: 'NONE',
    });
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'MOCK',
    });
    expect(apiGatewayMock.commandCalls(PutMethodResponseCommand)[0]?.args[0].input).toMatchObject({
      httpMethod: 'OPTIONS',
      statusCode: '200',
    });
    expect(
      apiGatewayMock.commandCalls(UpdateMethodResponseCommand)[0]?.args[0].input,
    ).toMatchObject({
      httpMethod: 'GET',
      patchOperations: [
        {
          op: 'add',
          path: '/responseParameters/method.response.header.Access-Control-Allow-Origin',
          value: 'false',
        },
      ],
    });
    const getMapping = apiGatewayMock
      .commandCalls(PutIntegrationResponseCommand)
      .find((call) => call.args[0].input.httpMethod === 'GET');
    expect(getMapping?.args[0].input).toMatchObject({
      responseTemplates: { 'application/json': '{}' },
      responseParameters: { 'method.response.header.Access-Control-Allow-Origin': "'*'" },
    });
  });

  it('should leave proxy methods to their backend and extend the default 4XX response', async () => {
    // Arrange
    apiGatewayMock.on(GetResourceCommand).resolves({ resourceMethods: { GET: {}, OPTIONS: {} } });
    apiGatewayMock
      .on(GetMethodCommand, { httpMethod: 'OPTIONS' })
      .resolves({ httpMethod: 'OPTIONS', methodIntegration: { type: 'MOCK' } });
    apiGatewayMock
      .on(GetMethodCommand, { httpMethod: 'GET' })
      .resolves({ httpMethod: 'GET', methodIntegration: { type: 'AWS_PROXY' } });
    apiGatewayMock.on(GetGatewayResponseCommand).resolves({
      statusCode: '400',
      responseParameters: { 'gatewayresponse.header.X-Kept': "'yes'" },
    });

    // Act
    const result = await service.enableCors(API_ID, RESOURCE_ID, {
      ...CORS,
      gatewayResponses: ['DEFAULT_4XX'],
    });

    // Assert
    expect(result).toEqual({ updatedMethods: ['OPTIONS'], proxyMethods: ['GET'] });
    expect(apiGatewayMock.commandCalls(PutMethodCommand)).toHaveLength(0);
    expect(apiGatewayMock.commandCalls(PutGatewayResponseCommand)[0]?.args[0].input).toEqual({
      restApiId: API_ID,
      responseType: 'DEFAULT_4XX',
      statusCode: '400',
      responseTemplates: undefined,
      responseParameters: {
        'gatewayresponse.header.X-Kept': "'yes'",
        'gatewayresponse.header.Access-Control-Allow-Origin': "'*'",
        'gatewayresponse.header.Access-Control-Allow-Headers': "'Content-Type'",
      },
    });
  });

  it('should refuse a method the resource does not have', async () => {
    // Arrange
    apiGatewayMock.on(GetResourceCommand).resolves({ resourceMethods: {} });

    // Act
    const enabling = service.enableCors(API_ID, RESOURCE_ID, CORS);

    // Assert
    await expect(enabling).rejects.toMatchObject({ name: 'ConflictException' });
  });
});
