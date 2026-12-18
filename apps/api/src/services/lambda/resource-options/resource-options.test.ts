import { CloudWatchLogsClient, DescribeLogGroupsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { DescribeTableCommand, DynamoDBClient, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { EventBridgeClient, ListEventBusesCommand } from '@aws-sdk/client-eventbridge';
import { LambdaClient, ListFunctionsCommand } from '@aws-sdk/client-lambda';
import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { ListTopicsCommand, SNSClient } from '@aws-sdk/client-sns';
import { ListQueuesCommand, SQSClient } from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createResourceOptionsRoutes } from './routes.js';

const mocks = {
  dynamoDb: mockClient(DynamoDBClient),
  logs: mockClient(CloudWatchLogsClient),
  eventBridge: mockClient(EventBridgeClient),
  lambda: mockClient(LambdaClient),
  s3: mockClient(S3Client),
  sns: mockClient(SNSClient),
  sqs: mockClient(SQSClient),
};
const ARN_PREFIX = 'us-east-1:000000000000';
const routes = withApiErrors(createResourceOptionsRoutes(createTestLambdaContext()));

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.reset();
  mocks.sqs.on(ListQueuesCommand).resolves({
    QueueUrls: ['https://sqs.us-east-1.amazonaws.com/000000000000/orders'],
  });
  mocks.sns.on(ListTopicsCommand).resolves({
    Topics: [{ TopicArn: `arn:aws:sns:${ARN_PREFIX}:alerts` }],
  });
  mocks.lambda.on(ListFunctionsCommand).resolves({ Functions: [activeConfiguration()] });
  mocks.eventBridge.on(ListEventBusesCommand).resolves({
    EventBuses: [{ Arn: `arn:aws:events:${ARN_PREFIX}:event-bus/default`, Name: 'default' }],
  });
  mocks.s3.on(ListBucketsCommand).resolves({ Buckets: [{ Name: 'reports' }] });
});

describe('GET /resource-options/:type', () => {
  it.each([
    ['queues', { arn: `arn:aws:sqs:${ARN_PREFIX}:orders`, name: 'orders' }],
    ['topics', { arn: `arn:aws:sns:${ARN_PREFIX}:alerts`, name: 'alerts' }],
    ['functions', { arn: TEST_FUNCTION_ARN, name: TEST_FUNCTION_NAME }],
    ['event-buses', { arn: `arn:aws:events:${ARN_PREFIX}:event-bus/default`, name: 'default' }],
    ['buckets', { arn: 'arn:aws:s3:::reports', name: 'reports' }],
  ])('should list %s by ARN and name', async (type, option) => {
    const response = await callRoute(routes, `/resource-options/${type}`);

    expect(response).toEqual({ status: 200, body: { options: [option] } });
  });

  it('should list log groups', async () => {
    const arn = `arn:aws:logs:${ARN_PREFIX}:log-group:/app/web`;
    mocks.logs
      .on(DescribeLogGroupsCommand)
      .resolves({ logGroups: [{ logGroupName: '/app/web', logGroupArn: arn }] });

    const response = await callRoute(routes, '/resource-options/log-groups');

    expect(response.body).toEqual({ options: [{ arn, name: '/app/web' }] });
  });

  it('should leave out tables whose stream is off', async () => {
    const streamArn = `arn:aws:dynamodb:${ARN_PREFIX}:table/orders/stream/1`;
    mocks.dynamoDb.on(ListTablesCommand).resolves({ TableNames: ['orders', 'archive'] });
    mocks.dynamoDb.on(DescribeTableCommand, { TableName: 'orders' }).resolves({
      Table: { StreamSpecification: { StreamEnabled: true }, LatestStreamArn: streamArn },
    });
    mocks.dynamoDb.on(DescribeTableCommand, { TableName: 'archive' }).resolves({
      Table: { LatestStreamArn: `${streamArn}-old` },
    });

    const response = await callRoute(routes, '/resource-options/table-streams');

    expect(response.body).toEqual({ options: [{ arn: streamArn, name: 'orders' }] });
  });

  it('should refuse a type no form asks for', async () => {
    const response = await callRoute(routes, '/resource-options/planets');

    expect(response.status).toBe(400);
  });
});

describe('GET /s3-buckets', () => {
  it('should list the buckets with their creation time', async () => {
    // Arrange
    const createdAt = new Date('2026-12-18T09:00:00.000Z');
    mocks.s3
      .on(ListBucketsCommand)
      .resolves({ Buckets: [{ Name: 'reports', CreationDate: createdAt }, { Name: 'logs' }] });

    // Act
    const response = await callRoute(routes, '/s3-buckets');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        buckets: [
          { name: 'reports', createdAt: createdAt.toISOString() },
          { name: 'logs', createdAt: null },
        ],
      },
    });
  });
});
