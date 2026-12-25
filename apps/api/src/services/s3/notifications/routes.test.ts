import {
  AddPermissionCommand,
  GetPolicyCommand,
  LambdaClient,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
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

  it('should refuse an edit of a notification that changed since the page was opened', async () => {
    const loaded = {
      name: 'removals',
      events: ['s3:ObjectRemoved:Delete'],
      prefix: '',
      suffix: '',
      destinationType: 'sns',
      destinationArn: TOPIC_ARN,
    };

    const refused = await send('PUT', `${PATH}/removals`, { ...NOTIFICATION, loaded });
    const storedBefore = storedConfigurations().length;
    const saved = await send('PUT', `${PATH}/removals`, {
      ...NOTIFICATION,
      loaded: { ...loaded, events: ['s3:ObjectRemoved:*'] },
    });

    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(storedBefore).toBe(0);
    expect(saved.status).toBe(204);
  });

  describe('when S3 refuses the notification', () => {
    const refusal = Object.assign(new Error('Configuration is ambiguously defined.'), {
      name: 'InvalidArgument',
      $metadata: { httpStatusCode: 400 },
    });
    const otherStatement = { Sid: 'other', Effect: 'Allow', Action: 'sqs:SendMessage' };
    const queuePolicy = JSON.stringify({ Version: '2012-10-17', Statement: [otherStatement] });

    beforeEach(() => {
      s3Mock.on(PutBucketNotificationConfigurationCommand).rejects(refusal);
    });

    it('should put back the queue and topic policies it changed', async () => {
      sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: { Policy: queuePolicy } });
      snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: { Policy: queuePolicy } });

      const queue = await send('POST', PATH, NOTIFICATION);
      const topic = await send('POST', PATH, { ...NOTIFICATION, destinationArn: TOPIC_ARN });

      expect([queue.status, topic.status]).toEqual([400, 400]);
      const queuePolicies = sqsMock
        .commandCalls(SetQueueAttributesCommand)
        .map((call) => call.args[0].input.Attributes?.Policy);
      const topicPolicies = snsMock
        .commandCalls(SetTopicAttributesCommand)
        .map((call) => call.args[0].input.AttributeValue);
      expect(queuePolicies).toHaveLength(2);
      expect(queuePolicies[1]).toBe(queuePolicy);
      expect(topicPolicies).toHaveLength(2);
      expect(topicPolicies[1]).toBe(queuePolicy);
    });

    it('should remove the function permission only when this save added it', async () => {
      lambdaMock
        .on(GetPolicyCommand)
        .resolvesOnce({})
        .resolves({
          Policy: JSON.stringify({ Statement: [{ Sid: 'playground-s3-photos' }] }),
        });
      lambdaMock.on(RemovePermissionCommand).resolves({});
      const notification = { ...NOTIFICATION, destinationArn: FUNCTION_ARN };

      await send('POST', PATH, notification);
      await send('POST', PATH, notification);

      expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(1);
      expect(lambdaMock.commandCalls(RemovePermissionCommand)[0]?.args[0].input).toEqual({
        FunctionName: FUNCTION_ARN,
        StatementId: 'playground-s3-photos',
      });
      expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(1);
    });

    it('should leave a queue policy alone that already allowed S3', async () => {
      await send('POST', PATH, NOTIFICATION);
      const added = sqsMock.commandCalls(SetQueueAttributesCommand)[0]?.args[0].input.Attributes;
      sqsMock.resetHistory();
      sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: { Policy: added?.Policy } });

      const response = await send('POST', PATH, NOTIFICATION);

      expect(response.status).toBe(400);
      expect(sqsMock.commandCalls(SetQueueAttributesCommand)).toHaveLength(0);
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
