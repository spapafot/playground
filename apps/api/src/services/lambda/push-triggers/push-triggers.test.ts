import { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';
import * as httpApi from '@aws-sdk/client-apigatewayv2';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import {
  CloudWatchLogsClient,
  PutSubscriptionFilterCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  EventBridgeClient,
  ListEventBusesCommand,
  ListRulesCommand,
  PutRuleCommand,
  PutTargetsCommand,
} from '@aws-sdk/client-eventbridge';
import {
  AddPermissionCommand,
  GetFunctionConfigurationCommand,
  GetPolicyCommand,
  LambdaClient,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import {
  GetBucketNotificationConfigurationCommand,
  PutBucketNotificationConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { ListSchedulesCommand, SchedulerClient } from '@aws-sdk/client-scheduler';
import {
  CreateTopicRuleCommand,
  DeleteTopicRuleCommand,
  GetTopicRuleCommand,
  IoTClient,
  ReplaceTopicRuleCommand,
} from '@aws-sdk/client-iot';
import { SNSClient } from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiError } from '../lambda-common.js';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_ACCOUNT_ID,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  TEST_REGION,
  withApiErrors,
} from '../lambda-test-context.js';
import { coversArn } from './api-gateway-trigger.js';
import { createPushTriggersRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const s3Mock = mockClient(S3Client);
const eventBridgeMock = mockClient(EventBridgeClient);
const schedulerMock = mockClient(SchedulerClient);
const logsMock = mockClient(CloudWatchLogsClient);
const httpApiMock = mockClient(ApiGatewayV2Client);
const iotMock = mockClient(IoTClient);
const otherMocks = [
  mockClient(CognitoIdentityProviderClient),
  mockClient(ElasticLoadBalancingV2Client),
  mockClient(SNSClient),
];

const TRIGGERS_PATH = `/functions/${TEST_FUNCTION_NAME}/push-triggers`;
const BUCKET_ARN = 'arn:aws:s3:::uploads';
const QUEUE_NOTIFICATION = { Id: 'other', QueueArn: 'arn:aws:sqs:us-east-1:0:q', Events: [] };
const FUNCTION_NOTIFICATION = {
  Id: 'mine',
  LambdaFunctionArn: TEST_FUNCTION_ARN,
  Events: ['s3:ObjectCreated:*' as const],
  Filter: { Key: { FilterRules: [{ Name: 'Prefix' as never, Value: 'in/' }] } },
};
const routes = withApiErrors(createPushTriggersRoutes(createTestLambdaContext()));

function allowSource(principal: string, sourceArn: string): void {
  lambdaMock.on(GetPolicyCommand).resolves({
    Policy: JSON.stringify({
      Statement: [
        {
          Sid: 'statement-1',
          Effect: 'Allow',
          Principal: { Service: principal },
          Action: 'lambda:InvokeFunction',
          Resource: TEST_FUNCTION_ARN,
          Condition: { ArnLike: { 'AWS:SourceArn': sourceArn } },
        },
      ],
    }),
  });
}

beforeEach(() => {
  for (const mock of otherMocks) mock.reset();
  lambdaMock.reset();
  s3Mock.reset();
  eventBridgeMock.reset();
  schedulerMock.reset();
  logsMock.reset();
  httpApiMock.reset();
  iotMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  lambdaMock.on(GetPolicyCommand).rejects(apiError('ResourceNotFoundException', 404, 'No policy'));
  lambdaMock.on(AddPermissionCommand).resolves({});
  lambdaMock.on(RemovePermissionCommand).resolves({});
  eventBridgeMock.on(ListEventBusesCommand).resolves({ EventBuses: [] });
  schedulerMock.on(ListSchedulesCommand).resolves({ Schedules: [] });
});

describe('S3 triggers', () => {
  it('should list the notifications of the buckets in the policy', async () => {
    // Arrange
    allowSource('s3.amazonaws.com', BUCKET_ARN);
    s3Mock
      .on(GetBucketNotificationConfigurationCommand)
      .resolves({ LambdaFunctionConfigurations: [FUNCTION_NOTIFICATION] });

    // Act
    const { body } = await callRoute(routes, TRIGGERS_PATH);

    // Assert
    expect(body).toEqual({
      pushTriggers: [
        {
          id: 's3:uploads:mine',
          source: 's3',
          sourceArn: BUCKET_ARN,
          notificationName: 'mine',
          events: ['s3:ObjectCreated:*'],
          prefix: 'in/',
          suffix: null,
        },
      ],
    });
  });

  it('should leave out a bucket that was deleted', async () => {
    allowSource('s3.amazonaws.com', BUCKET_ARN);
    s3Mock
      .on(GetBucketNotificationConfigurationCommand)
      .rejects(apiError('NoSuchBucket', 404, 'The bucket does not exist'));

    const response = await callRoute(routes, TRIGGERS_PATH);

    expect(response).toEqual({ status: 200, body: { pushTriggers: [] } });
  });

  it('should keep the other notifications of the bucket when it adds one', async () => {
    // Arrange
    s3Mock
      .on(GetBucketNotificationConfigurationCommand)
      .resolves({ QueueConfigurations: [QUEUE_NOTIFICATION] });
    s3Mock.on(PutBucketNotificationConfigurationCommand).resolves({});

    // Act
    const { status } = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 's3',
      bucketArn: BUCKET_ARN,
      events: ['s3:ObjectCreated:*'],
      suffix: '.png',
    });

    // Assert
    expect(status).toBe(204);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      Principal: 's3.amazonaws.com',
      SourceArn: BUCKET_ARN,
    });
    const [put] = s3Mock.commandCalls(PutBucketNotificationConfigurationCommand);
    expect(put?.args[0].input.NotificationConfiguration).toMatchObject({
      QueueConfigurations: [QUEUE_NOTIFICATION],
      LambdaFunctionConfigurations: [
        {
          LambdaFunctionArn: TEST_FUNCTION_ARN,
          Filter: { Key: { FilterRules: [{ Name: 'suffix', Value: '.png' }] } },
        },
      ],
    });
  });

  it('should take the new permission back when S3 refuses the notification', async () => {
    // Arrange
    s3Mock.on(GetBucketNotificationConfigurationCommand).resolves({});
    s3Mock
      .on(PutBucketNotificationConfigurationCommand)
      .rejects(apiError('InvalidArgument', 400, 'Configurations overlap'));

    // Act
    const response = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 's3',
      bucketArn: BUCKET_ARN,
      events: ['s3:ObjectCreated:*'],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(1);
  });

  it('should keep the permission while the bucket has another trigger', async () => {
    // Arrange
    allowSource('s3.amazonaws.com', BUCKET_ARN);
    const second = { ...FUNCTION_NOTIFICATION, Id: 'second' };
    s3Mock
      .on(GetBucketNotificationConfigurationCommand)
      .resolvesOnce({ LambdaFunctionConfigurations: [FUNCTION_NOTIFICATION, second] })
      .resolvesOnce({ LambdaFunctionConfigurations: [FUNCTION_NOTIFICATION, second] })
      .resolves({ LambdaFunctionConfigurations: [second] });
    s3Mock.on(PutBucketNotificationConfigurationCommand).resolves({});

    // Act
    const { status } = await callRoute(
      routes,
      `${TRIGGERS_PATH}/${encodeURIComponent('s3:uploads:mine')}`,
      'DELETE',
    );

    // Assert
    expect(status).toBe(204);
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
  });
});

describe('other triggers', () => {
  it('should refuse a new EventBridge rule whose name is taken', async () => {
    eventBridgeMock.on(ListRulesCommand).resolves({ Rules: [{ Name: 'nightly' }] });

    const response = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 'eventbridge',
      rule: { newRule: { name: 'nightly', scheduleExpression: 'rate(1 day)' } },
    });

    expect(response.status).toBe(409);
    expect(eventBridgeMock.commandCalls(PutRuleCommand)).toHaveLength(0);
  });

  it('should refuse a rule with both a pattern and a schedule', async () => {
    const response = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 'eventbridge',
      rule: {
        newRule: { name: 'both', scheduleExpression: 'rate(1 day)', eventPattern: '{}' },
      },
    });

    expect(response.status).toBe(400);
  });

  it('should refuse the log group the function writes to', async () => {
    const response = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 'logs',
      logGroupName: `/aws/lambda/${TEST_FUNCTION_NAME}`,
      filterName: 'loop',
      filterPattern: '',
    });

    expect(response.status).toBe(400);
    expect(logsMock.commandCalls(PutSubscriptionFilterCommand)).toHaveLength(0);
  });

  it('should delete the API it created when the connection fails', async () => {
    // Arrange
    httpApiMock.on(httpApi.CreateApiCommand).resolves({ ApiId: 'abc123' });
    httpApiMock.on(httpApi.CreateIntegrationCommand).resolves({ IntegrationId: 'i1' });
    httpApiMock
      .on(httpApi.CreateRouteCommand)
      .rejects(apiError('BadRequestException', 400, 'Refused'));
    httpApiMock.on(httpApi.DeleteApiCommand).resolves({});

    // Act
    const response = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 'apigateway',
      api: {
        newApi: { type: 'HTTP', name: 'a', stage: 'default', cors: false, detailedMetrics: false },
      },
      security: 'OPEN',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(httpApiMock.commandCalls(httpApi.DeleteApiCommand)[0]?.args[0].input).toEqual({
      ApiId: 'abc123',
    });
  });

  it('should show the permitted route of an HTTP API with its endpoint', async () => {
    // Arrange
    const apiArn = `arn:aws:execute-api:${TEST_REGION}:${TEST_ACCOUNT_ID}:abc123`;
    allowSource('apigateway.amazonaws.com', `${apiArn}/*/*/orders`);
    httpApiMock.on(httpApi.GetApiCommand).resolves({ Name: 'shop', ProtocolType: 'HTTP' });
    httpApiMock.on(httpApi.GetStagesCommand).resolves({ Items: [{ StageName: 'default' }] });
    httpApiMock
      .on(httpApi.GetIntegrationsCommand)
      .resolves({ Items: [{ IntegrationId: 'i1', IntegrationUri: TEST_FUNCTION_ARN }] });
    httpApiMock.on(httpApi.GetRoutesCommand).resolves({
      Items: [
        { RouteKey: 'ANY /orders', Target: 'integrations/i1', AuthorizationType: 'AWS_IAM' },
        { RouteKey: 'GET /hidden', Target: 'integrations/i1' },
      ],
    });

    // Act
    const { body } = await callRoute(routes, TRIGGERS_PATH);

    // Assert
    expect(body?.pushTriggers).toEqual([
      expect.objectContaining({
        apiName: 'shop',
        method: 'ANY',
        resourcePath: '/orders',
        authorization: 'AWS_IAM',
        apiEndpoint: 'https://127.0.0.1:9297/_aws/execute-api/abc123/default/orders',
      }),
    ]);
  });

  it('should answer 404 for a trigger that is gone', async () => {
    const response = await callRoute(routes, `${TRIGGERS_PATH}/sns:gone`, 'DELETE');

    expect(response.status).toBe(404);
  });
});

describe('triggers of a version', () => {
  const VERSION_ARN = `${TEST_FUNCTION_ARN}:1`;

  it('should connect a rule to the version under a target ID of its own', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConfigurationCommand, { Qualifier: '1' })
      .resolves({ ...activeConfiguration(), FunctionArn: VERSION_ARN });
    eventBridgeMock.on(PutTargetsCommand).resolves({ FailedEntries: [] });
    const ruleArn = `arn:aws:events:${TEST_REGION}:${TEST_ACCOUNT_ID}:rule/nightly`;

    // Act
    const response = await callRoute(routes, `${TRIGGERS_PATH}?qualifier=1`, 'POST', {
      source: 'eventbridge',
      rule: { ruleArn },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      FunctionName: VERSION_ARN,
      SourceArn: ruleArn,
    });
    expect(eventBridgeMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets).toEqual([
      { Id: `${TEST_FUNCTION_NAME}-1`, Arn: VERSION_ARN },
    ]);
  });

  it("should read the version's own resource-based policy", async () => {
    // Act
    await callRoute(routes, `${TRIGGERS_PATH}?qualifier=1`);

    // Assert
    expect(lambdaMock.commandCalls(GetPolicyCommand)[0]?.args[0].input).toEqual({
      FunctionName: TEST_FUNCTION_NAME,
      Qualifier: '1',
    });
  });
});

describe('AWS IoT triggers', () => {
  const RULE_ARN = `arn:aws:iot:${TEST_REGION}:${TEST_ACCOUNT_ID}:rule/sensors`;
  const OWN_ACTION = { lambda: { functionArn: TEST_FUNCTION_ARN } };
  const OTHER_ACTION = { sqs: { queueUrl: 'https://sqs/q', roleArn: 'arn:aws:iam::0:role/r' } };

  function ruleWith(actions: object[]) {
    return {
      ruleArn: RULE_ARN,
      rule: {
        ruleName: 'sensors',
        sql: "SELECT * FROM 'sensors/#'",
        description: 'Readings',
        actions,
        ruleDisabled: false,
        awsIotSqlVersion: '2016-03-23',
      },
    };
  }

  it('should create a rule that invokes the function after allowing AWS IoT', async () => {
    iotMock.on(CreateTopicRuleCommand).resolves({});

    const response = await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 'iot',
      rule: { newRule: { name: 'sensors', sql: "SELECT * FROM 'sensors/#'" } },
    });

    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      Principal: 'iot.amazonaws.com',
      SourceArn: RULE_ARN,
    });
    expect(iotMock.commandCalls(CreateTopicRuleCommand)[0]?.args[0].input).toMatchObject({
      ruleName: 'sensors',
      topicRulePayload: { sql: "SELECT * FROM 'sensors/#'", actions: [OWN_ACTION] },
    });
  });

  it('should add the function to an existing rule and keep its other actions', async () => {
    iotMock.on(GetTopicRuleCommand).resolves(ruleWith([OTHER_ACTION]) as never);
    iotMock.on(ReplaceTopicRuleCommand).resolves({});

    await callRoute(routes, TRIGGERS_PATH, 'POST', {
      source: 'iot',
      rule: { ruleArn: RULE_ARN },
    });

    expect(iotMock.commandCalls(ReplaceTopicRuleCommand)[0]?.args[0].input).toMatchObject({
      ruleName: 'sensors',
      topicRulePayload: {
        sql: "SELECT * FROM 'sensors/#'",
        description: 'Readings',
        actions: [OTHER_ACTION, OWN_ACTION],
      },
    });
  });

  it('should show the rule and delete it with the permission when the function is its only action', async () => {
    allowSource('iot.amazonaws.com', RULE_ARN);
    iotMock.on(GetTopicRuleCommand).resolves(ruleWith([OWN_ACTION]) as never);
    iotMock.on(DeleteTopicRuleCommand).resolves({});

    const listed = await callRoute(routes, TRIGGERS_PATH);
    const removed = await callRoute(routes, `${TRIGGERS_PATH}/iot:sensors`, 'DELETE');

    expect(listed.body?.pushTriggers).toEqual([
      {
        id: 'iot:sensors',
        source: 'iot',
        sourceArn: RULE_ARN,
        ruleName: 'sensors',
        sql: "SELECT * FROM 'sensors/#'",
        description: 'Readings',
        isEnabled: true,
        otherActionCount: 0,
      },
    ]);
    expect(removed.status).toBe(204);
    expect(iotMock.commandCalls(DeleteTopicRuleCommand)).toHaveLength(1);
    expect(lambdaMock.commandCalls(RemovePermissionCommand)[0]?.args[0].input.StatementId).toBe(
      'statement-1',
    );
  });

  it('should keep a rule with other actions and take only the function off it', async () => {
    allowSource('iot.amazonaws.com', RULE_ARN);
    iotMock.on(GetTopicRuleCommand).resolves(ruleWith([OTHER_ACTION, OWN_ACTION]) as never);
    iotMock.on(ReplaceTopicRuleCommand).resolves({});

    await callRoute(routes, `${TRIGGERS_PATH}/iot:sensors`, 'DELETE');

    expect(iotMock.commandCalls(DeleteTopicRuleCommand)).toHaveLength(0);
    expect(
      iotMock.commandCalls(ReplaceTopicRuleCommand)[0]?.args[0].input.topicRulePayload?.actions,
    ).toEqual([OTHER_ACTION]);
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(1);
  });
});

describe('coversArn', () => {
  it.each([
    ['arn:api/*/*/orders', 'arn:api/default/*/orders', true],
    ['arn:api/*', 'arn:api/default/GET/a/b', true],
    ['arn:api/prod/GET/orders', 'arn:api/default/GET/orders', false],
    ['arn:api/*/$connect', 'arn:api/default/$connect', true],
  ])('should compare %s with %s', (sourceArn, arn, expected) => {
    expect(coversArn(sourceArn, arn)).toBe(expected);
  });
});
