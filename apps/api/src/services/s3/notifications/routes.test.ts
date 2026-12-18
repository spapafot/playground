import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import {
  GetBucketNotificationConfigurationCommand,
  PutBucketNotificationConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  GetTopicAttributesCommand,
  SetTopicAttributesCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createNotificationsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const sqsMock = mockClient(SQSClient);
const snsMock = mockClient(SNSClient);
const lambdaMock = mockClient(LambdaClient);

const ARN_PREFIX = 'us-east-1:000000000000';
const QUEUE_ARN = `arn:aws:sqs:${ARN_PREFIX}:uploads`;
const TOPIC_ARN = `arn:aws:sns:${ARN_PREFIX}:uploads`;
const FUNCTION_ARN = `arn:aws:lambda:${ARN_PREFIX}:function:resize`;
const PATH = '/buckets/photos/event-notifications';

const NOTIFICATION = {
  name: 'uploads',
  events: ['s3:ObjectCreated:*'],
  prefix: 'in/',
  suffix: '',
  destinationArn: QUEUE_ARN,
};

function send(method: string, path: string, body: unknown) {
  const routes = withApiErrors(createNotificationsRoutes(createTestS3Context()));
  return callRoute(routes, path, method, body);
}

function storedConfigurations() {
  return s3Mock
    .commandCalls(PutBucketNotificationConfigurationCommand)
    .map((call) => call.args[0].input.NotificationConfiguration);
}

describe('S3 event notification routes', () => {
  beforeEach(() => {
    for (const mock of [s3Mock, sqsMock, snsMock, lambdaMock]) mock.reset();
    s3Mock.on(GetBucketNotificationConfigurationCommand).resolves({
      EventBridgeConfiguration: {},
      TopicConfigurations: [
        { Id: 'removals', TopicArn: TOPIC_ARN, Events: ['s3:ObjectRemoved:*'] },
      ],
    });
    s3Mock.on(PutBucketNotificationConfigurationCommand).resolves({});
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: 'queue-url' });
    sqsMock.on(GetQueueAttributesCommand).resolves({});
    sqsMock.on(SetQueueAttributesCommand).resolves({});
    snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: {} });
    snsMock.on(SetTopicAttributesCommand).resolves({});
    lambdaMock.on(AddPermissionCommand).resolves({});
  });

  it('should let S3 send to the queue and keep the other notifications', async () => {
    const response = await send('POST', PATH, NOTIFICATION);

    expect(response.status).toBe(201);
    const policy = sqsMock.commandCalls(SetQueueAttributesCommand)[0]?.args[0].input.Attributes;
    expect(JSON.parse(policy?.Policy ?? '{}')).toMatchObject({
      Statement: [
        {
          Principal: { Service: 's3.amazonaws.com' },
          Condition: { ArnEquals: { 'aws:SourceArn': 'arn:aws:s3:::photos' } },
        },
      ],
    });
    expect(storedConfigurations()[0]).toMatchObject({
      EventBridgeConfiguration: {},
      TopicConfigurations: [{ Id: 'removals' }],
      QueueConfigurations: [
        {
          Id: 'uploads',
          QueueArn: QUEUE_ARN,
          Filter: { Key: { FilterRules: [{ Name: 'prefix', Value: 'in/' }] } },
        },
      ],
    });
  });

  it('should extend the policy of a topic and of a function', async () => {
    await send('POST', PATH, { ...NOTIFICATION, destinationArn: TOPIC_ARN });
    await send('POST', PATH, { ...NOTIFICATION, destinationArn: FUNCTION_ARN });

    const topicPolicy = snsMock.commandCalls(SetTopicAttributesCommand)[0]?.args[0].input;
    expect(topicPolicy).toMatchObject({ TopicArn: TOPIC_ARN, AttributeName: 'Policy' });
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: 'playground-s3-photos',
      Action: 'lambda:InvokeFunction',
      Principal: 's3.amazonaws.com',
      SourceArn: 'arn:aws:s3:::photos',
    });
  });

  it('should replace the edited notification, even with a new name and destination', async () => {
    const response = await send('PUT', `${PATH}/removals`, NOTIFICATION);

    expect(response.status).toBe(204);
    expect(storedConfigurations()[0]).toMatchObject({
      TopicConfigurations: [],
      QueueConfigurations: [{ Id: 'uploads' }],
    });
  });

  it('should refuse a taken name, an unknown notification and another ARN', async () => {
    const taken = await send('POST', PATH, { ...NOTIFICATION, name: 'removals' });
    const unknown = await send('PUT', `${PATH}/nothing`, NOTIFICATION);
    const badArn = await send('POST', PATH, { ...NOTIFICATION, destinationArn: 'arn:aws:s3:::b' });

    expect([taken.status, unknown.status, badArn.status]).toEqual([409, 404, 400]);
    expect(storedConfigurations()).toHaveLength(0);
  });

  it('should delete the named notifications only', async () => {
    const response = await send('DELETE', PATH, { names: ['removals'] });

    expect(response.status).toBe(204);
    expect(storedConfigurations()[0]).toMatchObject({
      EventBridgeConfiguration: {},
      TopicConfigurations: [],
    });
  });

  it('should turn EventBridge off without touching the notifications', async () => {
    await send('PUT', '/buckets/photos/eventbridge', { enabled: false });

    expect(storedConfigurations()[0]).toMatchObject({
      EventBridgeConfiguration: undefined,
      TopicConfigurations: [{ Id: 'removals' }],
    });
  });
});
