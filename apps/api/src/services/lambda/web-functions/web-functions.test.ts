import { CreateRoleCommand, IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import {
  CreateWebFunctionCommand,
  CreateWebFunctionEndpointCommand,
  CreateWebFunctionRevisionCommand,
  GetResourcePolicyCommand,
  GetWebFunctionCommand,
  GetWebFunctionEndpointCommand,
  GetWebFunctionRevisionCommand,
  LambdaWebClient,
  ListTagsCommand,
  ListWebFunctionEndpointsCommand,
  ListWebFunctionRevisionsCommand,
  PutResourcePolicyCommand,
  UpdateWebFunctionEndpointCommand,
} from '@aws-sdk/client-lambda-web';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiError } from '../lambda-common.js';
import {
  callRoute,
  createTestLambdaContext,
  TEST_ACCOUNT_ID,
  TEST_REGION,
  TEST_ROLE_ARN,
  withApiErrors,
} from '../lambda-test-context.js';
import { createTagsRoutes } from '../tags/routes.js';
import { createWebFunctionsRoutes } from './routes.js';

const webMock = mockClient(LambdaWebClient);
const iamMock = mockClient(IAMClient);
const context = createTestLambdaContext();
const routes = withApiErrors(createWebFunctionsRoutes(context));

const NAME = 'shop';
const ARN = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:web-function/${NAME}`;
const CREATED_AT = new Date('2026-12-18T07:41:54.325Z');
const FIRST_REVISION = '00000000-0000-0000-0000-000000000001';
const SECOND_REVISION = '00000000-0000-0000-0000-000000000002';
const RATE_LIMIT = 500;
const CREATE_BODY = {
  functionName: NAME,
  s3Bucket: 'code',
  s3Key: 'shop.zip',
  runtime: 'nodejs24.x',
  executionRole: { type: 'create' },
  environment: { STAGE: 'dev' },
  endpoint: { name: 'live', authType: 'IamAuth', autoDeploymentMode: 'LatestRevision' },
};

describe('Lambda Web Functions routes', () => {
  beforeEach(() => {
    webMock.reset();
    iamMock.reset();
  });

  it('should create the function, its first revision and endpoint with a new logging role', async () => {
    iamMock.on(CreateRoleCommand).resolves({
      Role: { Arn: TEST_ROLE_ARN, RoleName: 'r', Path: '/', RoleId: 'id', CreateDate: new Date() },
    });
    webMock.on(CreateWebFunctionCommand).resolves({
      functionName: NAME,
      functionArn: ARN,
      state: 'Pending',
      createdAt: CREATED_AT,
    });

    const response = await callRoute(routes, '/web-functions', 'POST', CREATE_BODY);

    expect(response.status).toBe(201);
    expect(response.body?.webFunction).toMatchObject({
      name: NAME,
      state: 'Pending',
      createdAt: CREATED_AT.toISOString(),
    });
    const rolePolicy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input.PolicyDocument;
    expect(rolePolicy).toContain('/aws/lambda/web/shop');
    expect(webMock.commandCalls(CreateWebFunctionCommand)[0]?.args[0].input).toMatchObject({
      functionName: NAME,
      revisionConfig: {
        buildConfig: {
          codeConfig: { s3Object: { bucket: 'code', key: 'shop.zip' } },
          runtimeConfig: { runtime: 'nodejs24.x' },
        },
        serviceConfig: { executionRoleArn: TEST_ROLE_ARN, environmentVariables: { STAGE: 'dev' } },
      },
      endpointConfig: {
        endpointName: 'live',
        endpointType: 'HomeRegion',
        authType: 'IamAuth',
        autoDeploymentMode: 'LatestRevision',
      },
    });
  });

  it('should refuse a runtime whose web server the emulator cannot run', async () => {
    const response = await callRoute(routes, '/web-functions', 'POST', {
      ...CREATE_BODY,
      runtime: 'python3.13',
    });

    expect(response.status).toBe(400);
    expect(webMock.commandCalls(CreateWebFunctionCommand)).toHaveLength(0);
  });

  it('should refuse a network connector without its version', async () => {
    const connectorArn = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:network-connector:nc-1`;

    const unversioned = await callRoute(routes, '/web-functions', 'POST', {
      ...CREATE_BODY,
      networkConnectorArn: connectorArn,
    });

    expect(unversioned.status).toBe(400);
    expect(webMock.commandCalls(CreateWebFunctionCommand)).toHaveLength(0);
  });

  it('should return the function with its revisions newest first and its endpoint URLs', async () => {
    webMock.on(GetWebFunctionCommand).resolves({ functionName: NAME, functionArn: ARN });
    webMock.on(ListWebFunctionRevisionsCommand).resolves({
      revisions: [
        {
          revisionArn: 'a',
          revisionId: FIRST_REVISION,
          state: 'Active',
          stateReason: 'The revision is active.',
          createdAt: CREATED_AT,
        },
        {
          revisionArn: 'b',
          revisionId: SECOND_REVISION,
          state: 'Pending',
          stateReason: 'The revision is being created.',
          createdAt: CREATED_AT,
        },
      ],
    });
    webMock.on(ListWebFunctionEndpointsCommand).resolves({
      endpoints: [
        {
          endpointArn: 'e',
          endpointName: 'live',
          endpointType: 'HomeRegion',
          domainName: '127.0.0.1:10500',
          authType: 'ApplicationManaged',
          autoDeploymentMode: 'Disabled',
          revisionWeights: [{ revisionId: FIRST_REVISION, weight: 100 }],
          regions: [TEST_REGION],
          state: 'Active',
          stateReason: 'The endpoint is active.',
          createdAt: CREATED_AT,
          updatedAt: CREATED_AT,
        },
      ],
    });

    const response = await callRoute(routes, `/web-functions/${NAME}`);

    expect(response.status).toBe(200);
    const webFunction = response.body?.webFunction as {
      revisions: { revisionId: string }[];
      endpoints: { url: string }[];
    };
    expect(webFunction.revisions.map((revision) => revision.revisionId)).toEqual([
      SECOND_REVISION,
      FIRST_REVISION,
    ]);
    expect(webFunction.endpoints[0]?.url).toBe('https://127.0.0.1:10500');
  });

  it('should create an endpoint with a throttle and split weights', async () => {
    webMock.on(CreateWebFunctionEndpointCommand).resolves({
      endpointArn: 'e',
      endpointName: 'canary',
      endpointType: 'HomeRegion',
      domainName: '127.0.0.1:10501',
      authType: 'ApplicationManaged',
    });
    const weights = [
      { revisionId: FIRST_REVISION, weight: 90 },
      { revisionId: SECOND_REVISION, weight: 10 },
    ];

    const response = await callRoute(routes, `/web-functions/${NAME}/endpoints`, 'POST', {
      name: 'canary',
      authType: 'ApplicationManaged',
      autoDeploymentMode: 'Disabled',
      revisionWeights: weights,
      rateLimit: RATE_LIMIT,
    });

    expect(response.status).toBe(201);
    expect(webMock.commandCalls(CreateWebFunctionEndpointCommand)[0]?.args[0].input).toMatchObject({
      functionName: NAME,
      endpointName: 'canary',
      revisionWeights: weights,
      throttleConfig: { rateLimit: RATE_LIMIT },
    });
  });

  it('should refuse new weights when the traffic was moved elsewhere', async () => {
    // Arrange
    const moved = [{ revisionId: SECOND_REVISION, weight: 100 }];
    webMock.on(GetWebFunctionEndpointCommand).resolves({ revisionWeights: moved });
    webMock.on(UpdateWebFunctionEndpointCommand).resolves({});
    const save = (revisionWeights: { revisionId: string; weight: number }[]) =>
      callRoute(routes, `/web-functions/${NAME}/endpoints/canary`, 'PUT', {
        revisionWeights: [
          { revisionId: FIRST_REVISION, weight: 80 },
          { revisionId: SECOND_REVISION, weight: 20 },
        ],
        loaded: { revisionWeights },
      });

    // Act
    const refused = await save([{ revisionId: FIRST_REVISION, weight: 100 }]);
    const saved = await save(moved);

    // Assert
    expect(refused).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(saved.status).toBe(204);
    expect(webMock.commandCalls(UpdateWebFunctionEndpointCommand)).toHaveLength(1);
  });

  it('should remove the limits that an edit clears', async () => {
    webMock.on(UpdateWebFunctionEndpointCommand).resolves({});

    const response = await callRoute(routes, `/web-functions/${NAME}/endpoints/canary`, 'PUT', {
      authType: 'ApplicationManaged',
      autoDeploymentMode: 'LatestRevision',
      rateLimit: null,
      maxEnvironments: null,
    });

    expect(response.status).toBe(204);
    const [update] = webMock.commandCalls(UpdateWebFunctionEndpointCommand);
    expect(update?.args[0].input).toMatchObject({ throttleConfig: {}, scalingConfig: {} });
    expect(update?.args[0].input.throttleConfig?.rateLimit).toBeUndefined();
  });

  it('should send only the settings of an endpoint that changed', async () => {
    webMock.on(UpdateWebFunctionEndpointCommand).resolves({});

    await callRoute(routes, `/web-functions/${NAME}/endpoints/canary`, 'PUT', { description: '' });

    expect(webMock.commandCalls(UpdateWebFunctionEndpointCommand)[0]?.args[0].input).toEqual({
      functionName: NAME,
      endpointName: 'canary',
      description: '',
    });
  });

  describe('a new revision', () => {
    const NEW_REVISION = {
      s3Bucket: 'code',
      s3Key: 'shop-v2.zip',
      runtime: 'nodejs24.x',
      environment: { STAGE: 'prod' },
      executionRoleArn: TEST_ROLE_ARN,
    };
    const LATEST = {
      revisionId: SECOND_REVISION,
      kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/web',
      serviceConfig: {
        executionRoleArn: TEST_ROLE_ARN,
        environmentVariables: { STAGE: 'dev', REMOVED: '1' },
        egressNetworkConnectorArn: 'arn:removed-in-the-form',
        maxConcurrencyPerEnvironment: 7,
        telemetryConfig: { loggingConfig: { logGroup: '/shop', systemLogLevel: 'WARN' as const } },
      },
    };

    beforeEach(() => {
      webMock.on(ListWebFunctionRevisionsCommand).resolves({
        revisions: [FIRST_REVISION, SECOND_REVISION].map((revisionId) => ({ revisionId })) as never,
      });
      webMock.on(GetWebFunctionRevisionCommand).resolves(LATEST as never);
      webMock.on(CreateWebFunctionRevisionCommand).resolves({ revisionId: 'new' });
    });

    it('should keep the settings of the latest one that the form does not have', async () => {
      const response = await callRoute(routes, `/web-functions/${NAME}/revisions`, 'POST', {
        ...NEW_REVISION,
        loaded: { latestRevisionId: SECOND_REVISION },
      });

      expect(response.status).toBe(201);
      const input = webMock.commandCalls(CreateWebFunctionRevisionCommand)[0]?.args[0].input;
      expect(input).toMatchObject({ kmsKeyArn: LATEST.kmsKeyArn });
      expect(input?.serviceConfig).toEqual({
        executionRoleArn: TEST_ROLE_ARN,
        environmentVariables: { STAGE: 'prod' },
        maxConcurrencyPerEnvironment: 7,
        telemetryConfig: LATEST.serviceConfig.telemetryConfig,
      });
    });

    it('should be refused when the form started from an older one', async () => {
      const response = await callRoute(routes, `/web-functions/${NAME}/revisions`, 'POST', {
        ...NEW_REVISION,
        loaded: { latestRevisionId: FIRST_REVISION },
      });

      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(webMock.commandCalls(CreateWebFunctionRevisionCommand)).toHaveLength(0);
    });
  });

  it('should refuse a policy when another one was stored since the editor opened', async () => {
    webMock.on(GetWebFunctionCommand).resolves({ functionName: NAME, functionArn: ARN });
    webMock.on(GetResourcePolicyCommand).resolves({ policy: '{"Statement":[{"Sid":"new"}]}' });
    webMock.on(PutResourcePolicyCommand).resolves({});
    const save = (loaded: string | null) =>
      callRoute(routes, `/web-functions/${NAME}/policy`, 'PUT', { policy: '{}', loaded });

    const refused = await save(null);
    const saved = await save('{ "Statement": [{ "Sid": "new" }] }');

    expect(refused).toMatchObject({ status: 409, body: { error: { code: 'ChangedSinceOpened' } } });
    expect(saved.status).toBe(204);
    expect(webMock.commandCalls(PutResourcePolicyCommand)).toHaveLength(1);
  });

  it.each([50, 1500, 20_000])('should refuse the rate limit %d', async (rateLimit) => {
    const response = await callRoute(routes, `/web-functions/${NAME}/endpoints`, 'POST', {
      name: 'canary',
      authType: 'ApplicationManaged',
      autoDeploymentMode: 'LatestRevision',
      rateLimit,
    });

    expect(response.status).toBe(400);
    expect(webMock.commandCalls(CreateWebFunctionEndpointCommand)).toHaveLength(0);
  });

  it('should refuse revision weights that do not add up to 100', async () => {
    const response = await callRoute(routes, `/web-functions/${NAME}/endpoints`, 'POST', {
      name: 'canary',
      authType: 'ApplicationManaged',
      autoDeploymentMode: 'Disabled',
      revisionWeights: [{ revisionId: FIRST_REVISION, weight: 40 }],
    });

    expect(response.status).toBe(400);
  });

  it('should answer a null policy for a function without one', async () => {
    webMock.on(GetWebFunctionCommand).resolves({ functionName: NAME, functionArn: ARN });
    webMock
      .on(GetResourcePolicyCommand)
      .rejects(apiError('ResourceNotFoundException', 404, 'The function does not have a policy.'));

    const response = await callRoute(routes, `/web-functions/${NAME}/policy`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ policy: null });
  });

  it('should read the tags of a Web Function with its own tagging operation', async () => {
    webMock.on(ListTagsCommand).resolves({ tags: { team: 'web' } });
    const tagRoutes = withApiErrors(createTagsRoutes(context));

    const response = await callRoute(tagRoutes, `/resource-tags/${encodeURIComponent(ARN)}`);

    expect(response.body).toEqual({ tags: { team: 'web' } });
    expect(webMock.commandCalls(ListTagsCommand)[0]?.args[0].input).toEqual({ resource: ARN });
  });
});
