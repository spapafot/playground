import {
  APIGatewayClient,
  GetGatewayResponseCommand,
  GetMethodCommand,
  GetResourceCommand,
  type Method,
  NotFoundException,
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
  type CorsSettings,
  createRestCorsService,
  type EnableCorsInput,
  preflightCorsHeaders,
} from './rest-cors-service.js';

const API_ID = 'r1s2t3u4v5';
const RESOURCE_ID = 'res1';
const HEADER_PREFIX = 'method.response.header.';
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

const EVERY_METHOD = "'DELETE,GET,HEAD,OPTIONS,PATCH,POST,PUT'";
const EVERY_METHOD_BUT_OPTIONS = ['DELETE', 'GET', 'HEAD', 'PATCH', 'POST', 'PUT'];

/** An OPTIONS method that lets one origin in, with a mapping that the page does not know. */
const RESTRICTED_OPTIONS: Method = {
  httpMethod: 'OPTIONS',
  methodResponses: { '200': { statusCode: '200' } },
  methodIntegration: {
    type: 'MOCK',
    integrationResponses: {
      '200': {
        statusCode: '200',
        responseParameters: {
          [`${HEADER_PREFIX}Access-Control-Allow-Headers`]: "'Content-Type'",
          [`${HEADER_PREFIX}Access-Control-Allow-Methods`]: "'DELETE,GET,OPTIONS'",
          [`${HEADER_PREFIX}Access-Control-Allow-Origin`]: "'https://a.example.com'",
          [`${HEADER_PREFIX}Access-Control-Allow-Credentials`]: "'true'",
          [`${HEADER_PREFIX}Access-Control-Max-Age`]: "'600'",
          [`${HEADER_PREFIX}Vary`]: "'Origin'",
        },
      },
    },
  },
};
const RESTRICTED: CorsSettings = {
  methods: ['DELETE', 'GET'],
  allowHeaders: 'Content-Type',
  allowOrigin: 'https://a.example.com',
  exposeHeaders: '',
  maxAge: 600,
  allowCredentials: true,
};

/** The same OPTIONS method with another list of allowed methods. */
function optionsAllowing(allowMethods: string): Method {
  const response = RESTRICTED_OPTIONS.methodIntegration?.integrationResponses?.['200'];
  return {
    ...RESTRICTED_OPTIONS,
    methodIntegration: {
      type: 'MOCK',
      integrationResponses: {
        '200': {
          ...response,
          responseParameters: {
            ...response?.responseParameters,
            [`${HEADER_PREFIX}Access-Control-Allow-Methods`]: allowMethods,
          },
        },
      },
    },
  };
}

describe('getCors', () => {
  it('should read the stored settings from the OPTIONS method', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves(RESTRICTED_OPTIONS);

    // Act and assert
    expect(await service.getCors(API_ID, RESOURCE_ID)).toEqual(RESTRICTED);
  });

  it.each(["'ANY,OPTIONS'", EVERY_METHOD])(
    'should read a stored list of %s as every method by its name',
    async (allowMethods) => {
      // Arrange
      apiGatewayMock.on(GetMethodCommand).resolves(optionsAllowing(allowMethods));

      // Act and assert
      expect(await service.getCors(API_ID, RESOURCE_ID)).toEqual({
        ...RESTRICTED,
        methods: EVERY_METHOD_BUT_OPTIONS,
      });
    },
  );

  it.each(["'*'", "'*,OPTIONS'"])('should read a stored list of %s as *', async (allowMethods) => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves(optionsAllowing(allowMethods));

    // Act and assert
    expect(await service.getCors(API_ID, RESOURCE_ID)).toEqual({ ...RESTRICTED, methods: ['*'] });
  });

  it('should answer null for a resource without an OPTIONS method', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .rejects(new NotFoundException({ message: 'Invalid Method identifier', $metadata: {} }));

    // Act and assert
    expect(await service.getCors(API_ID, RESOURCE_ID)).toBeNull();
  });
});

describe('enableCors on a resource that has CORS', () => {
  beforeEach(() => {
    apiGatewayMock.on(GetResourceCommand).resolves({ resourceMethods: { GET: {}, OPTIONS: {} } });
    apiGatewayMock.on(GetMethodCommand, { httpMethod: 'OPTIONS' }).resolves(RESTRICTED_OPTIONS);
    apiGatewayMock
      .on(GetMethodCommand, { httpMethod: 'GET' })
      .resolves({ httpMethod: 'GET', methodIntegration: { type: 'AWS_PROXY' } });
  });

  it('should take away a header that is off and keep the mappings the page does not show', async () => {
    // Act
    await service.enableCors(API_ID, RESOURCE_ID, {
      ...RESTRICTED,
      methods: ['GET'],
      maxAge: 60,
      allowCredentials: false,
      gatewayResponses: [],
      loaded: RESTRICTED,
    });

    // Assert
    expect(
      apiGatewayMock.commandCalls(PutIntegrationResponseCommand)[0]?.args[0].input
        .responseParameters,
    ).toEqual({
      [`${HEADER_PREFIX}Access-Control-Allow-Headers`]: "'Content-Type'",
      // The resource has no DELETE method, so the page cannot have unticked it
      [`${HEADER_PREFIX}Access-Control-Allow-Methods`]: "'DELETE,GET,OPTIONS'",
      [`${HEADER_PREFIX}Access-Control-Allow-Origin`]: "'https://a.example.com'",
      [`${HEADER_PREFIX}Access-Control-Max-Age`]: "'60'",
      [`${HEADER_PREFIX}Vary`]: "'Origin'",
    });
  });

  it('should refuse a save from settings that are no longer the stored ones', async () => {
    // Act
    const enabling = service.enableCors(API_ID, RESOURCE_ID, {
      ...CORS,
      loaded: { ...RESTRICTED, allowOrigin: '*' },
    });

    // Assert
    await expect(enabling).rejects.toThrow(
      'The CORS settings of the resource changed since you opened this page',
    );
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
  });
});

/** The Access-Control-Allow-Methods that a save writes. */
function storedMethods(): string | undefined {
  return apiGatewayMock.commandCalls(PutIntegrationResponseCommand)[0]?.args[0].input
    .responseParameters?.[`${HEADER_PREFIX}Access-Control-Allow-Methods`];
}

function arrangeResource(ownMethods: string[], allowMethods: string): void {
  apiGatewayMock.on(GetResourceCommand).resolves({
    resourceMethods: Object.fromEntries([...ownMethods, 'OPTIONS'].map((method) => [method, {}])),
  });
  apiGatewayMock.on(GetMethodCommand).resolves({ methodIntegration: { type: 'AWS_PROXY' } });
  apiGatewayMock
    .on(GetMethodCommand, { httpMethod: 'OPTIONS' })
    .resolves(optionsAllowing(allowMethods));
}

describe('enableCors on a resource whose stored methods are *', () => {
  it.each([
    ['keep * while every method is ticked', ['GET', 'POST'], false, "'*'"],
    ['name the ticked methods once one is not', ['GET'], false, "'GET,OPTIONS'"],
    ['name the methods for credentials', ['GET', 'POST'], true, "'GET,OPTIONS,POST'"],
  ])('should %s', async (_case, methods, allowCredentials, expected) => {
    // Arrange
    arrangeResource(['GET', 'POST'], "'*,OPTIONS'");

    // Act
    const result = await service.enableCors(API_ID, RESOURCE_ID, {
      ...CORS,
      methods,
      allowCredentials,
    });

    // Assert
    expect(storedMethods()).toBe(expected);
    expect(result.proxyMethods).toEqual(methods);
  });
});

describe('enableCors on a resource with an ANY method', () => {
  it.each([[['ANY']], [EVERY_METHOD_BUT_OPTIONS]])(
    'should write the methods that ANY stands for when %j is sent',
    async (methods) => {
      // Arrange
      arrangeResource(['ANY'], "'ANY,OPTIONS'");

      // Act
      const result = await service.enableCors(API_ID, RESOURCE_ID, { ...CORS, methods });

      // Assert
      expect(storedMethods()).toBe(EVERY_METHOD);
      expect(result).toEqual({ updatedMethods: ['OPTIONS'], proxyMethods: ['ANY'] });
    },
  );

  it('should allow only the chosen methods and keep one that no resource method can have', async () => {
    // Arrange
    arrangeResource(['ANY', 'GET'], "'ANY,OPTIONS,TRACE'");

    // Act
    const result = await service.enableCors(API_ID, RESOURCE_ID, {
      ...CORS,
      methods: ['GET', 'PUT'],
    });

    // Assert
    expect(storedMethods()).toBe("'GET,OPTIONS,PUT,TRACE'");
    expect(result.proxyMethods).toEqual(['GET', 'ANY']);
  });

  it('should leave the ANY method alone when only the own method of the resource is chosen', async () => {
    // Arrange
    arrangeResource(['ANY', 'GET'], EVERY_METHOD);

    // Act
    const result = await service.enableCors(API_ID, RESOURCE_ID, CORS);

    // Assert
    expect(storedMethods()).toBe("'GET,OPTIONS'");
    expect(result.proxyMethods).toEqual(['GET']);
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

  it('should refuse a method that the resource no longer has', async () => {
    // Arrange
    apiGatewayMock.on(GetResourceCommand).resolves({ resourceMethods: {} });

    // Act
    const enabling = service.enableCors(API_ID, RESOURCE_ID, CORS);

    // Assert
    await expect(enabling).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      message: expect.stringContaining('The methods of the resource changed') as string,
      $metadata: { httpStatusCode: 409 },
    });
  });

  it('should answer 409 for an OPTIONS method that a backend answers', async () => {
    // Arrange
    apiGatewayMock.on(GetResourceCommand).resolves({ resourceMethods: { GET: {}, OPTIONS: {} } });
    apiGatewayMock.on(GetMethodCommand).resolves({ methodIntegration: { type: 'AWS_PROXY' } });

    // Act
    const enabling = service.enableCors(API_ID, RESOURCE_ID, CORS);

    // Assert
    await expect(enabling).rejects.toMatchObject({
      name: 'ConflictException',
      $metadata: { httpStatusCode: 409 },
    });
  });
});
