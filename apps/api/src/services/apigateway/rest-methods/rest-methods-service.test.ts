import {
  APIGatewayClient,
  CreateRequestValidatorCommand,
  DeleteIntegrationResponseCommand,
  GetMethodCommand,
  GetRequestValidatorCommand,
  GetRequestValidatorsCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodResponseCommand,
  UpdateMethodCommand,
  UpdateMethodResponseCommand,
} from '@aws-sdk/client-api-gateway';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import {
  createRestMethodsService,
  type EditMethodRequestInput,
  type IntegrationRequestInput,
} from './rest-methods-service.js';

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

const OPEN_METHOD_REQUEST: EditMethodRequestInput = {
  authorizationType: 'NONE',
  authorizerId: null,
  authorizationScopes: [],
  apiKeyRequired: false,
  requestValidator: 'NONE',
  operationName: '',
  requestParameters: {},
  requestModels: {},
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
    const method = await service.updateMethodRequest(KEY, {
      authorizationType: 'NONE',
      authorizerId: null,
      authorizationScopes: [],
      apiKeyRequired: true,
      requestValidator: 'NONE',
      operationName: '',
      requestParameters: {},
      requestModels: {},
    });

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
    await service.updateMethodRequest(KEY, {
      authorizationType: 'NONE',
      authorizerId: null,
      authorizationScopes: [],
      apiKeyRequired: false,
      requestValidator: 'NONE',
      operationName: '',
      requestParameters: {},
      requestModels: {},
    });

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateMethodCommand)).toHaveLength(0);
  });
});

describe('updateIntegrationRequest', () => {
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
    await service.updateMethodResponse(KEY, '200', {
      headers: {},
      models: { 'application/json': 'Error' },
    });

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
    await expect(creating).rejects.toMatchObject({ name: 'ConflictException' });
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
  });

  it('should save the pattern, header mappings and templates of a response', async () => {
    // Arrange
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET' });

    // Act
    await service.updateIntegrationResponse(KEY, '400', {
      selectionPattern: '4\\d{2}',
      contentHandling: 'CONVERT_TO_TEXT',
      headerMappings: { 'X-Error': 'integration.response.header.x-error' },
      templates: { 'application/json': '{"error": true}' },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)[0]?.args[0].input).toEqual({
      ...KEY,
      statusCode: '400',
      selectionPattern: '4\\d{2}',
      contentHandling: 'CONVERT_TO_TEXT',
      responseParameters: {
        'method.response.header.X-Error': 'integration.response.header.x-error',
      },
      responseTemplates: { 'application/json': '{"error": true}' },
    });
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
    const method = await service.updateMethodRequest(KEY, {
      ...OPEN_METHOD_REQUEST,
      requestValidator: 'BODY',
    });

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
    await service.updateMethodRequest(KEY, {
      ...OPEN_METHOD_REQUEST,
      requestValidator: 'BODY_AND_PARAMETERS',
    });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateRequestValidatorCommand)[0]?.args[0].input).toEqual({
      restApiId: KEY.restApiId,
      name: 'Validate body, query string parameters, and headers',
      validateRequestBody: true,
      validateRequestParameters: true,
    });
  });
});
