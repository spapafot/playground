import {
  APIGatewayClient,
  CreateDeploymentCommand,
  DeleteMethodCommand,
  GetMethodCommand,
  GetStagesCommand,
  GetTagsCommand,
  PutIntegrationCommand,
  PutIntegrationResponseCommand,
  PutMethodCommand,
  PutMethodResponseCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-api-gateway';
import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import {
  functionArnFromIntegrationUri,
  restApiArn,
  toLambdaIntegrationUri,
  toRestApiSummary,
  toRestIntegrationSummary,
  toRestResource,
} from './rest-api-mappers.js';
import { createRestApiService } from './rest-api-service.js';

const REST_API_ID = 'r1s2t3u4v5';
const RESOURCE_ID = 'abc123';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:pets-handler';
const LAMBDA_URI =
  'arn:aws:apigateway:us-east-1:lambda:path/2015-03-31/functions/' + `${FUNCTION_ARN}/invocations`;
const EXECUTE_API_BASE_URL = 'https://127.0.0.1:9297/_aws/execute-api';
const REST_API_ARN = `arn:aws:apigateway:us-east-1::/restapis/${REST_API_ID}`;

const apiGatewayMock = mockClient(APIGatewayClient);
const lambdaMock = mockClient(LambdaClient);
const service = createRestApiService(createTestApigatewayContext());

beforeEach(() => {
  apiGatewayMock.reset();
  lambdaMock.reset();
});

describe('Lambda integration URIs', () => {
  it('should build the invocation URI in the region of the function', () => {
    expect(toLambdaIntegrationUri(FUNCTION_ARN)).toBe(LAMBDA_URI);
  });

  it('should read the function ARN back from the invocation URI', () => {
    expect(functionArnFromIntegrationUri(toLambdaIntegrationUri(FUNCTION_ARN))).toBe(FUNCTION_ARN);
  });

  it.each([
    ['an HTTP URL', 'https://example.com/pets'],
    ['no URI', undefined],
    ['another AWS service', 'arn:aws:apigateway:us-east-1:sqs:path/000000000000/queue'],
  ])('should find no function in %s', (_case, uri) => {
    expect(functionArnFromIntegrationUri(uri)).toBeNull();
  });
});

describe('toRestIntegrationSummary', () => {
  it('should mark a Lambda proxy integration with its function', () => {
    expect(
      toRestIntegrationSummary({ type: 'AWS_PROXY', httpMethod: 'POST', uri: LAMBDA_URI }),
    ).toMatchObject({ kind: 'lambda', proxy: true, functionArn: FUNCTION_ARN });
  });

  it.each([
    ['HTTP', 'http', false],
    ['HTTP_PROXY', 'http', true],
    ['MOCK', 'mock', false],
  ] as const)('should map a %s integration', (type, kind, proxy) => {
    expect(toRestIntegrationSummary({ type })).toMatchObject({ type, kind, proxy });
  });
});

describe('toRestResource', () => {
  it('should list the methods of a resource in alphabetical order', () => {
    // Arrange
    const resource = {
      id: RESOURCE_ID,
      parentId: 'root',
      pathPart: 'pets',
      path: '/pets',
      resourceMethods: {
        POST: { httpMethod: 'POST' },
        GET: { httpMethod: 'GET', methodIntegration: { type: 'MOCK' as const } },
        DELETE: { httpMethod: 'DELETE', authorizationType: 'AWS_IAM', apiKeyRequired: true },
      },
    };

    // Act
    const mapped = toRestResource(resource);

    // Assert
    expect(mapped.methods.map((method) => method.httpMethod)).toEqual(['DELETE', 'GET', 'POST']);
    expect(mapped.methods[0]).toEqual({
      httpMethod: 'DELETE',
      authorizationType: 'AWS_IAM',
      apiKeyRequired: true,
      integration: null,
    });
    expect(mapped.methods[1]?.integration?.kind).toBe('mock');
  });

  it('should map the root resource without a parent or path part', () => {
    expect(toRestResource({ id: 'root', path: '/' })).toEqual({
      id: 'root',
      parentId: null,
      pathPart: null,
      path: '/',
      methods: [],
    });
  });
});

describe('toRestApiSummary', () => {
  it('should take the endpoint type from the endpoint configuration', () => {
    // Arrange
    const api = {
      id: REST_API_ID,
      name: 'pets',
      description: '',
      createdDate: new Date('2026-11-14T10:00:00.000Z'),
      endpointConfiguration: { types: ['EDGE' as const] },
      securityPolicy: 'TLS_1_0' as const,
      apiStatus: 'AVAILABLE' as const,
    };

    // Act
    const summary = toRestApiSummary(api);

    // Assert
    expect(summary).toEqual({
      id: REST_API_ID,
      name: 'pets',
      description: null,
      createdDate: '2026-11-14T10:00:00.000Z',
      endpointType: 'EDGE',
      securityPolicy: 'TLS_1_0',
      apiStatus: 'AVAILABLE',
    });
  });
});

describe('createMethod', () => {
  function arrangeMethodCalls(): void {
    apiGatewayMock.on(PutMethodCommand).resolves({ httpMethod: 'GET' });
    apiGatewayMock.on(PutIntegrationCommand).resolves({});
    apiGatewayMock.on(PutMethodResponseCommand).resolves({});
    apiGatewayMock.on(PutIntegrationResponseCommand).resolves({});
    apiGatewayMock.on(GetMethodCommand).resolves({ httpMethod: 'GET', authorizationType: 'NONE' });
    lambdaMock.on(AddPermissionCommand).resolves({});
  }

  it('should create a Lambda proxy method and allow API Gateway to invoke the function', async () => {
    // Arrange
    arrangeMethodCalls();

    // Act
    const method = await service.createMethod(REST_API_ID, RESOURCE_ID, {
      httpMethod: 'GET',
      integration: {
        type: 'lambda',
        functionArn: FUNCTION_ARN,
        proxy: true,
        grantPermission: true,
      },
    });

    // Assert
    expect(method.httpMethod).toBe('GET');
    expect(apiGatewayMock.commandCalls(PutMethodCommand)[0]?.args[0].input).toEqual({
      restApiId: REST_API_ID,
      resourceId: RESOURCE_ID,
      httpMethod: 'GET',
      authorizationType: 'NONE',
    });
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toEqual({
      restApiId: REST_API_ID,
      resourceId: RESOURCE_ID,
      httpMethod: 'GET',
      type: 'AWS_PROXY',
      integrationHttpMethod: 'POST',
      uri: LAMBDA_URI,
    });
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      FunctionName: FUNCTION_ARN,
      SourceArn: `arn:aws:execute-api:us-east-1:000000000000:${REST_API_ID}/*`,
    });
    expect(apiGatewayMock.commandCalls(PutMethodResponseCommand)).toHaveLength(0);
    expect(apiGatewayMock.commandCalls(PutIntegrationResponseCommand)).toHaveLength(0);
  });

  it('should give a mock method a request template and 200 responses', async () => {
    // Arrange
    arrangeMethodCalls();

    // Act
    await service.createMethod(REST_API_ID, RESOURCE_ID, {
      httpMethod: 'GET',
      integration: { type: 'mock' },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'MOCK',
      requestTemplates: { 'application/json': '{"statusCode": 200}' },
    });
    expect(apiGatewayMock.commandCalls(PutMethodResponseCommand)[0]?.args[0].input).toMatchObject({
      statusCode: '200',
      responseModels: { 'application/json': 'Empty' },
    });
    expect(
      apiGatewayMock.commandCalls(PutIntegrationResponseCommand)[0]?.args[0].input,
    ).toMatchObject({ statusCode: '200' });
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });

  it('should call an HTTP backend with the method of the API method by default', async () => {
    // Arrange
    arrangeMethodCalls();

    // Act
    await service.createMethod(REST_API_ID, RESOURCE_ID, {
      httpMethod: 'POST',
      integration: { type: 'http', method: '', url: 'https://example.com', proxy: true },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(PutIntegrationCommand)[0]?.args[0].input).toMatchObject({
      type: 'HTTP_PROXY',
      integrationHttpMethod: 'POST',
      uri: 'https://example.com',
    });
  });

  it('should delete the method again and rethrow when its integration fails', async () => {
    // Arrange
    arrangeMethodCalls();
    const badRequest = Object.assign(new Error('Invalid integration'), {
      name: 'BadRequestException',
      $metadata: { httpStatusCode: 400 },
    });
    apiGatewayMock.on(PutIntegrationCommand).rejects(badRequest);
    apiGatewayMock.on(DeleteMethodCommand).resolves({});

    // Act
    const result = service.createMethod(REST_API_ID, RESOURCE_ID, {
      httpMethod: 'GET',
      integration: { type: 'mock' },
    });

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'BadRequestException' });
    expect(apiGatewayMock.commandCalls(DeleteMethodCommand)[0]?.args[0].input).toEqual({
      restApiId: REST_API_ID,
      resourceId: RESOURCE_ID,
      httpMethod: 'GET',
    });
  });
});

describe('stages and deployments', () => {
  it('should list the stages by name with their invoke URLs', async () => {
    // Arrange
    apiGatewayMock.on(GetStagesCommand).resolves({
      item: [
        { stageName: 'test', deploymentId: 'd2' },
        { stageName: 'prod', deploymentId: 'd1', description: 'Production' },
      ],
    });

    // Act
    const stages = await service.listStages(REST_API_ID);

    // Assert
    expect(stages.map((stage) => [stage.name, stage.deploymentId, stage.invokeUrl])).toEqual([
      ['prod', 'd1', `${EXECUTE_API_BASE_URL}/${REST_API_ID}/prod`],
      ['test', 'd2', `${EXECUTE_API_BASE_URL}/${REST_API_ID}/test`],
    ]);
    expect(stages[0]?.description).toBe('Production');
  });

  it('should deploy to the named stage and return the deployment ID', async () => {
    // Arrange
    apiGatewayMock.on(CreateDeploymentCommand).resolves({ id: 'dep1' });

    // Act
    const deployment = await service.deploy(REST_API_ID, {
      stageName: 'prod',
      stageDescription: '',
      description: 'First release',
    });

    // Assert
    expect(deployment).toEqual({ deploymentId: 'dep1' });
    expect(apiGatewayMock.commandCalls(CreateDeploymentCommand)[0]?.args[0].input).toEqual({
      restApiId: REST_API_ID,
      stageName: 'prod',
      stageDescription: undefined,
      description: 'First release',
    });
  });
});

describe('REST API tags', () => {
  it('should build the REST API ARN without an account ID', () => {
    expect(restApiArn('us-east-1', REST_API_ID)).toBe(REST_API_ARN);
  });

  it('should read the tags of the API by its ARN', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({ tags: { env: 'dev' } });

    // Act
    const tags = await service.getTags(REST_API_ID);

    // Assert
    expect(tags).toEqual({ env: 'dev' });
    expect(apiGatewayMock.commandCalls(GetTagsCommand)[0]?.args[0].input).toEqual({
      resourceArn: REST_API_ARN,
    });
  });

  it('should answer no tags when the API has none', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({});

    // Act
    const tags = await service.getTags(REST_API_ID);

    // Assert
    expect(tags).toEqual({});
  });

  it('should untag removed keys and tag new or changed ones', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({ tags: { env: 'dev', team: 'core', keep: 'x' } });
    apiGatewayMock.on(UntagResourceCommand).resolves({});
    apiGatewayMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags(REST_API_ID, { env: 'prod', keep: 'x', owner: 'me' });

    // Assert
    expect(apiGatewayMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: REST_API_ARN,
      tagKeys: ['team'],
    });
    expect(apiGatewayMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: REST_API_ARN,
      tags: { env: 'prod', owner: 'me' },
    });
  });

  it('should save only the change to the opened tags', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({
      tags: { env: 'dev', team: 'core', owner: 'changed-elsewhere', added: 'elsewhere' },
    });
    apiGatewayMock.on(UntagResourceCommand).resolves({});
    apiGatewayMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags(
      REST_API_ID,
      { env: 'prod', owner: 'me' },
      { env: 'dev', team: 'core', owner: 'me' },
    );

    // Assert
    expect(apiGatewayMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: REST_API_ARN,
      tags: { env: 'prod' },
    });
    expect(apiGatewayMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: REST_API_ARN,
      tagKeys: ['team'],
    });
  });

  it('should send nothing when the tags did not change', async () => {
    // Arrange
    apiGatewayMock.on(GetTagsCommand).resolves({ tags: { env: 'dev' } });

    // Act
    await service.setTags(REST_API_ID, { env: 'dev' });

    // Assert
    expect(apiGatewayMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(apiGatewayMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });
});
