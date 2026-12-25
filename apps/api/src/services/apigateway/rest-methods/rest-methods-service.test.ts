import {
  APIGatewayClient,
  CreateRequestValidatorCommand,
  DeleteIntegrationResponseCommand,
  DeleteMethodResponseCommand,
  GetMethodCommand,
  GetRequestValidatorCommand,
  GetRequestValidatorsCommand,
  type Integration,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodResponseCommand,
  UpdateIntegrationCommand,
  UpdateIntegrationResponseCommand,
  UpdateMethodCommand,
  UpdateMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import type { IntegrationRequestInput } from './integration-request.js';
import { createRestMethodsService } from './rest-methods-service.js';

const KEY = { restApiId: 'r1s2t3u4v5', resourceId: 'abc123', httpMethod: 'GET' };
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:pets-handler';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/apigateway-sqs';
const HTTP_INTEGRATION: IntegrationRequestInput = {
  integration: { type: 'http', method: 'GET', url: 'https://example.com/pets', proxy: false },
  timeoutInMillis: 29000,
  passthroughBehavior: 'WHEN_NO_MATCH',
  contentHandling: null,
  requestParameters: { 'integration.request.header.x-source': "'playground'" },
  requestTemplates: { 'application/json': '{"id": "$input.params(\'id\')"}' },
};

const STORED_INTEGRATION: Integration = {
  type: 'HTTP',
  httpMethod: 'GET',
  uri: 'https://example.com/pets',
  connectionType: 'INTERNET',
  credentials: ROLE_ARN,
  timeoutInMillis: 29000,
  passthroughBehavior: 'WHEN_NO_MATCH',
  cacheNamespace: 'pets',
  cacheKeyParameters: ['method.request.querystring.page'],
  tlsConfig: { insecureSkipVerification: true },
  requestTemplates: { 'application/json': '{}', 'text/xml': '<pet/>' },
  integrationResponses: { '200': { statusCode: '200' }, '404': { statusCode: '404' } },
};
const LOADED_BACKEND = {
  kind: 'http' as const,
  proxy: false,
  httpMethod: 'GET',
  uri: 'https://example.com/pets',
  connectionId: null,
  credentials: ROLE_ARN,
};

const apiGatewayMock = mockClient(APIGatewayClient);
const lambdaMock = mockClient(LambdaClient);
const service = createRestMethodsService(createTestApigatewayContext());

beforeEach(() => {
  apiGatewayMock.reset();
  lambdaMock.reset();
});

describe('updateMethodRequest', () => {
  it('should send only the changed settings as patch operations', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolvesOnce({ httpMethod: 'GET', authorizationType: 'NONE' })
      .resolves({ httpMethod: 'GET', authorizationType: 'NONE', apiKeyRequired: true });

    // Act
    const method = await service.updateMethodRequest(KEY, { apiKeyRequired: true });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateMethodCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      patchOperations: [{ op: 'replace', path: '/apiKeyRequired', value: 'true' }],
    });
    expect(method.apiKeyRequired).toBe(true);
  });

  it('should not call UpdateMethod when nothing changed', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET', authorizationType: 'NONE' });

    // Act
    await service.updateMethodRequest(KEY, { apiKeyRequired: false, operationName: '' });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateMethodCommand)).toHaveLength(0);
  });
});

describe('updateMethodRequest with an authorization that changed elsewhere', () => {
  const OPENED = {
    authorizationType: 'COGNITO_USER_POOLS',
    authorizerId: 'pool01',
    authorizationScopes: ['email', 'profile'],
  };
  const EMAIL_ONLY = {
    authorizationType: 'COGNITO_USER_POOLS' as const,
    authorizerId: 'pool01',
    authorizationScopes: ['email'],
  };

  it.each([
    ['another authorizer', { authorizationType: 'CUSTOM', authorizerId: 'lambda1' }],
    ['another scope', { ...OPENED, authorizationScopes: ['email', 'profile', 'phone'] }],
  ])('should refuse new scopes once the method has %s', async (_case, stored) => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET', ...stored });

    // Act
    const save = service.updateMethodRequest(KEY, { authorization: EMAIL_ONLY, loaded: OPENED });

    // Assert
    await expect(save).rejects.toThrow('The authorization of GET changed since you opened');
    expect(apiGatewayMock.commandCalls(UpdateMethodCommand)).toHaveLength(0);
  });

  it('should save new scopes of the authorization that the form was opened with', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET', ...OPENED });

    // Act
    await service.updateMethodRequest(KEY, { authorization: EMAIL_ONLY, loaded: OPENED });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateMethodCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      patchOperations: [{ op: 'remove', path: '/authorizationScopes', value: 'profile' }],
    });
  });
});

describe('updateIntegrationRequest', () => {
  it('should change one setting in place and leave the rest of the integration', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: STORED_INTEGRATION });

    // Act
    await service.updateIntegrationRequest(KEY, {
      timeoutInMillis: 5000,
      requestTemplates: { 'application/json': '{"a": 1}' },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateIntegrationCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      patchOperations: [
        { op: 'replace', path: '/timeoutInMillis', value: '5000' },
        { op: 'replace', path: '/requestTemplates/application~1json', value: '{"a": 1}' },
      ],
    });
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)).toHaveLength(0);
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
  });

  it('should change the URL of the same kind of backend in place', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: STORED_INTEGRATION });

    // Act
    await service.updateIntegrationRequest(KEY, {
      integration: { type: 'http', method: 'GET', url: 'https://example.com/new', proxy: false },
      loaded: LOADED_BACKEND,
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateIntegrationCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      patchOperations: [{ op: 'replace', path: '/uri', value: 'https://example.com/new' }],
    });
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)).toHaveLength(0);
  });

  it('should carry the settings the form lacks over when the proxy choice changes', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: STORED_INTEGRATION });

    // Act
    await service.updateIntegrationRequest(KEY, {
      integration: { type: 'http', method: 'GET', url: 'https://example.com/pets', proxy: true },
      loaded: LOADED_BACKEND,
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'HTTP_PROXY',
      credentials: ROLE_ARN,
      timeoutInMillis: 29000,
      cacheNamespace: 'pets',
      cacheKeyParameters: ['method.request.querystring.page'],
      tlsConfig: { insecureSkipVerification: true },
      requestTemplates: STORED_INTEGRATION.requestTemplates,
    });
  });

  it('should not give the role of an HTTP backend to a Lambda function', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: STORED_INTEGRATION });

    // Act
    await service.updateIntegrationRequest(KEY, {
      integration: {
        type: 'lambda',
        functionArn: FUNCTION_ARN,
        proxy: true,
        grantPermission: false,
      },
    });

    // Assert
    const input = apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input;
    expect(input).toMatchObject({ type: 'AWS_PROXY', cacheNamespace: 'pets' });
    expect(input?.credentials).toBeUndefined();
    expect(input?.tlsConfig).toBeUndefined();
  });

  it('should keep a function with a stage variable when the proxy choice changes', async () => {
    // Arrange
    const uri =
      'arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/${stageVariables.arn}/invocations';
    apiGatewayMock.on(GetMethodCommand).resolves({
      httpMethod: 'GET',
      methodIntegration: { type: 'AWS_PROXY', httpMethod: 'POST', uri },
    });

    // Act
    await service.updateIntegrationRequest(KEY, {
      integration: {
        type: 'lambda',
        functionArn: '${stageVariables.arn}',
        proxy: false,
        grantPermission: true,
      },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'AWS',
      uri,
    });
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });

  it('should refuse a backend that was changed since the form was opened', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({
      httpMethod: 'GET',
      methodIntegration: { ...STORED_INTEGRATION, uri: 'https://example.com/elsewhere' },
    });

    // Act
    const saving = service.updateIntegrationRequest(KEY, {
      integration: { type: 'http', method: 'GET', url: 'https://example.com/new', proxy: false },
      loaded: LOADED_BACKEND,
    });

    // Assert
    await expect(saving).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(apiGatewayMock.commandCalls(UpdateIntegrationCommand)).toHaveLength(0);
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)).toHaveLength(0);
  });

  it('should put the former integration back when its responses cannot be restored', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: STORED_INTEGRATION });
    apiGatewayMock
      .on(PutIntegrationResponseCommand)
      .rejectsOnce(new Error('Too many requests'))
      .resolves({});

    // Act
    const saving = service.updateIntegrationRequest(KEY, { integration: { type: 'mock' } });

    // Assert
    await expect(saving).rejects.toThrow('Too many requests');
    const puts = apiGatewayMock.commandCalls(PutIntegrationCommand).map((c) => c.args[0].input);
    expect(puts.map((input) => input.type)).toEqual(['MOCK', 'HTTP']);
    expect(puts[1]).toMatchObject({
      integrationHttpMethod: 'GET',
      uri: 'https://example.com/pets',
      credentials: ROLE_ARN,
      tlsConfig: { insecureSkipVerification: true },
    });
    const responses = apiGatewayMock
      .commandCalls(PutIntegrationResponseCommand)
      .map((c) => c.args[0].input.statusCode);
    expect(responses).toEqual(['200', '200', '404']);
  });

  it('should say what to check when the former integration cannot be put back either', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: STORED_INTEGRATION });
    apiGatewayMock
      .on(PutIntegrationCommand)
      .resolvesOnce({})
      .rejects(new Error('Service unavailable'));
    apiGatewayMock.on(PutIntegrationResponseCommand).rejects(new Error('Too many requests'));

    // Act
    const saving = service.updateIntegrationRequest(KEY, { integration: { type: 'mock' } });

    // Assert
    await expect(saving).rejects.toThrow(
      'Too many requests. Check the integration request and the responses of GET.',
    );
  });

  it('should remove the added 200 method response when its integration response fails', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolves({ httpMethod: 'GET', methodIntegration: { type: 'HTTP_PROXY' } });
    apiGatewayMock.on(PutIntegrationResponseCommand).rejects(new Error('Too many requests'));

    // Act
    const saving = service.updateIntegrationRequest(KEY, { integration: { type: 'mock' } });

    // Assert
    await expect(saving).rejects.toThrow(/^Too many requests$/);
    expect(
      apiGatewayMock.commandCalls(DeleteMethodResponseCommand).map((c) => c.args[0].input),
    ).toEqual([{ ...KEY, statusCode: '200' }]);
    const puts = apiGatewayMock.commandCalls(PutIntegrationCommand).map((c) => c.args[0].input);
    expect(puts.map((input) => input.type)).toEqual(['MOCK', 'HTTP_PROXY']);
  });

  it('should replace the integration and put its integration responses back', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({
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
    await service.updateIntegrationRequest(KEY, HTTP_INTEGRATION);

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      ...KEY,
      type: 'HTTP',
      integrationHttpMethod: 'GET',
      uri: 'https://example.com/pets',
      timeoutInMillis: 29000,
      requestParameters: HTTP_INTEGRATION.requestParameters,
      requestTemplates: HTTP_INTEGRATION.requestTemplates,
    });
    expect(
      apiGatewayMock.commandCalls(PutIntegrationResponseCommand)[0]?.args[0].input,
    ).toMatchObject({ ...KEY, statusCode: '200', responseTemplates: { 'application/json': '{}' } });
    expect(apiGatewayMock.commandCalls(PutMethodResponseCommand)).toHaveLength(0);
  });

  it('should add the 200 responses when a proxy integration becomes a non-proxy one', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({
      httpMethod: 'GET',
      methodIntegration: { type: 'HTTP_PROXY' },
    });

    // Act
    await service.updateIntegrationRequest(KEY, HTTP_INTEGRATION);

    // Assert
    expect(apiGatewayMock.commandCalls(PutMethodResponseCommand)[0]?.args[0].input).toMatchObject({
      statusCode: '200',
    });
    expect(
      apiGatewayMock.commandCalls(PutIntegrationResponseCommand)[0]?.args[0].input,
    ).toMatchObject({ statusCode: '200' });
  });

  it('should put no responses for a Lambda proxy integration and grant the invoke permission', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET' });
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    await service.updateIntegrationRequest(KEY, {
      ...HTTP_INTEGRATION,
      integration: {
        type: 'lambda',
        functionArn: FUNCTION_ARN,
        proxy: true,
        grantPermission: true,
      },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'AWS_PROXY',
      integrationHttpMethod: 'POST',
    });
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(1);
  });

  it('should build an AWS service integration URI with its role', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET' });

    // Act
    await service.updateIntegrationRequest(KEY, {
      ...HTTP_INTEGRATION,
      integration: {
        type: 'aws',
        service: 'sqs',
        subdomain: '',
        method: 'POST',
        actionType: 'path',
        actionValue: '000000000000/orders',
        roleArn: ROLE_ARN,
      },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'AWS',
      integrationHttpMethod: 'POST',
      uri: 'arn:aws:apigateway:us-east-1:sqs:path/000000000000/orders',
      credentials: ROLE_ARN,
    });
  });

  it('should send a VPC link integration through its link', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET' });

    // Act
    await service.updateIntegrationRequest(KEY, {
      ...HTTP_INTEGRATION,
      integration: {
        type: 'vpc-link',
        method: 'GET',
        url: 'http://internal.example.com',
        proxy: true,
        vpcLinkId: 'vl1',
      },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'HTTP_PROXY',
      connectionType: 'VPC_LINK',
      connectionId: 'vl1',
    });
  });
});

describe('method responses', () => {
  it('should create a method response with header parameters and models', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET' });

    // Act
    await service.createMethodResponse(KEY, '404', {
      headers: { 'X-Request-Id': false },
      models: { 'application/json': 'Error' },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutMethodResponseCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      statusCode: '404',
      responseParameters: { 'method.response.header.X-Request-Id': false },
      responseModels: { 'application/json': 'Error' },
    });
  });

  it('should patch only what changed in a method response', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({
      httpMethod: 'GET',
      methodResponses: {
        '200': { statusCode: '200', responseModels: { 'application/json': 'Empty' } },
      },
    });

    // Act
    await service.updateMethodResponse(KEY, '200', { models: { 'application/json': 'Error' } });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateMethodResponseCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      statusCode: '200',
      patchOperations: [
        { op: 'replace', path: '/responseModels/application~1json', value: 'Error' },
      ],
    });
  });
});

describe('integration responses', () => {
  it('should refuse to create a response for a status code that already has one', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({
      httpMethod: 'GET',
      methodIntegration: { integrationResponses: { '200': { statusCode: '200' } } },
    });

    // Act
    const creating = service.createIntegrationResponse(KEY, '200', {
      selectionPattern: '',
      contentHandling: null,
      headerMappings: {},
      templates: {},
    });

    // Assert
    await expect(creating).rejects.toMatchObject({
      name: 'ConflictException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
  });

  it('should change only the named settings of an integration response', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({
      httpMethod: 'GET',
      methodIntegration: {
        integrationResponses: {
          '400': {
            statusCode: '400',
            selectionPattern: '4..',
            contentHandling: 'CONVERT_TO_TEXT',
            responseParameters: { 'method.response.header.X-Old': "'1'" },
            responseTemplates: { 'text/xml': '<error/>' },
          },
        },
      },
    });

    // Act
    await service.updateIntegrationResponse(KEY, '400', {
      selectionPattern: '4\\d{2}',
      contentHandling: null,
      headerMappings: { 'X-Error': 'integration.response.header.x-error', 'X-Old': null },
      templates: { 'application/json': '{"error": true}' },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateIntegrationResponseCommand)[0]?.args[0].input).toEqual(
      {
        ...KEY,
        statusCode: '400',
        patchOperations: [
          { op: 'replace', path: '/selectionPattern', value: '4\\d{2}' },
          { op: 'remove', path: '/contentHandling' },
          {
            op: 'add',
            path: '/responseParameters/method.response.header.X-Error',
            value: 'integration.response.header.x-error',
          },
          { op: 'remove', path: '/responseParameters/method.response.header.X-Old' },
          { op: 'add', path: '/responseTemplates/application~1json', value: '{"error": true}' },
        ],
      },
    );
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
  });

  it('should delete an integration response by status code', async () => {
    // Act
    await service.deleteIntegrationResponse(KEY, '400');

    // Assert
    expect(apiGatewayMock.commandCalls(DeleteIntegrationResponseCommand)[0]?.args[0].input).toEqual(
      { ...KEY, statusCode: '400' },
    );
  });
});

describe('request validators', () => {
  it('should reuse a validator that checks the body when the method asks for one', async () => {
    // Arrange
    apiGatewayMock
      .on(GetMethodCommand)
      .resolvesOnce({ httpMethod: 'GET' })
      .resolves({ httpMethod: 'GET', requestValidatorId: 'v1' });
    apiGatewayMock.on(GetRequestValidatorsCommand).resolves({
      items: [{ id: 'v1', validateRequestBody: true, validateRequestParameters: false }],
    });
    apiGatewayMock.on(GetRequestValidatorCommand).resolves({ id: 'v1', validateRequestBody: true });

    // Act
    const method = await service.updateMethodRequest(KEY, { requestValidator: 'BODY' });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateRequestValidatorCommand)).toHaveLength(0);
    expect(apiGatewayMock.commandCalls(UpdateMethodCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      patchOperations: [{ op: 'replace', path: '/requestValidatorId', value: 'v1' }],
    });
    expect(method.requestValidator).toBe('BODY');
  });

  it('should create the validator the console names when the API has none', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET' });
    apiGatewayMock.on(GetRequestValidatorsCommand).resolves({ items: [] });
    apiGatewayMock.on(CreateRequestValidatorCommand).resolves({ id: 'v2' });

    // Act
    await service.updateMethodRequest(KEY, { requestValidator: 'BODY_AND_PARAMETERS' });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateRequestValidatorCommand)[0]?.args[0].input).toEqual({
      restApiId: KEY.restApiId,
      name: 'Validate body, query string parameters, and headers',
      validateRequestBody: true,
      validateRequestParameters: true,
    });
  });
});
