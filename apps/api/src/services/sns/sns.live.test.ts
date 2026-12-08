import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../test/live-lambda.js';
import type { SubscriptionDetail, SubscriptionSummary, TopicDetail } from './sns-service.js';

const NAME_PREFIX = 'lc-sns';
const ACCOUNT_ID = '000000000000';
const REGION = 'us-east-1';
const RECEIVE_WAIT_SECONDS = 5;
const SETTLE_WAIT_SECONDS = 2;

interface ReceivedMessage {
  body: string;
}

const app = liveApp();
const createdTopicArns: string[] = [];
const createdQueueNames: string[] = [];
const createdFunctionNames: string[] = [];

const { createLoggingFunction, deleteLoggingFunction, waitForLogMessage, functionStatementIds } =
  createLiveLambdaHelpers(app);

function topicPath(topicArn: string): string {
  return `/api/sns/topics/${encodeURIComponent(topicArn)}`;
}

function subscriptionPath(subscriptionArn: string): string {
  return `/api/sns/subscriptions/${encodeURIComponent(subscriptionArn)}`;
}

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function createTopic(body: Record<string, unknown>): Promise<string> {
  const response = await sendJson('/api/sns/topics', 'POST', body);
  expect(response.status).toBe(201);
  const { arn } = (await response.json()) as { arn: string };
  createdTopicArns.push(arn);
  return arn;
}

async function getTopic(topicArn: string): Promise<TopicDetail> {
  const response = await app.request(topicPath(topicArn));
  expect(response.status).toBe(200);
  return ((await response.json()) as { topic: TopicDetail }).topic;
}

/** SNS drops messages for a queue whose policy does not let the topic send to it. */
function queuePolicyAllowing(queueArn: string, topicArn: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: 'sns.amazonaws.com' },
        Action: 'sqs:SendMessage',
        Resource: queueArn,
        Condition: { ArnEquals: { 'aws:SourceArn': topicArn } },
      },
    ],
  });
}

async function receiveBodies(queueName: string, waitTimeSeconds: number): Promise<string[]> {
  const response = await sendJson(`/api/sqs/queues/${queueName}/receive`, 'POST', {
    maxMessages: 10,
    waitTimeSeconds,
  });
  expect(response.status).toBe(200);
  const { messages } = (await response.json()) as { messages: ReceivedMessage[] };
  return messages.map((message) => message.body);
}

afterAll(async () => {
  for (const topicArn of createdTopicArns) {
    await app.request(topicPath(topicArn), { method: 'DELETE' });
  }
  for (const queueName of createdQueueNames) {
    await app.request(`/api/sqs/queues/${queueName}`, { method: 'DELETE' });
  }
  for (const functionName of createdFunctionNames) {
    await deleteLoggingFunction(functionName);
  }
});

describeLive('SNS against the live emulator', () => {
  it('should create, read, list and delete a Standard topic', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);

    // Act
    const topicArn = await createTopic({ name, attributes: { DisplayName: 'Live test' } });
    const topic = await getTopic(topicArn);
    const listResponse = await app.request('/api/sns/topics');
    const deleteResponse = await app.request(topicPath(topicArn), { method: 'DELETE' });
    const afterDeleteResponse = await app.request(topicPath(topicArn));

    // Assert
    expect(topicArn).toBe(`arn:aws:sns:${REGION}:${ACCOUNT_ID}:${name}`);
    expect(topic).toMatchObject({
      name,
      type: 'Standard',
      displayName: 'Live test',
      owner: ACCOUNT_ID,
      contentBasedDeduplication: null,
      maximumMessageSize: 262144,
    });
    const { topics } = (await listResponse.json()) as { topics: { arn: string }[] };
    expect(topics.map((listed) => listed.arn)).toContain(topicArn);
    expect(deleteResponse.status).toBe(204);
    expect(afterDeleteResponse.status).toBe(404);
  });

  it('should create a FIFO topic and publish to it with a sequence number', async () => {
    // Arrange
    const name = `${uniqueName(NAME_PREFIX)}.fifo`;
    const topicArn = await createTopic({
      name,
      attributes: {
        FifoTopic: 'true',
        ContentBasedDeduplication: 'true',
        FifoThroughputScope: 'MessageGroup',
      },
    });

    // Act
    const topic = await getTopic(topicArn);
    const publishResponse = await sendJson(`${topicPath(topicArn)}/publish`, 'POST', {
      message: 'fifo message',
      messageGroupId: 'group-1',
    });

    // Assert
    expect(topic).toMatchObject({
      type: 'FIFO',
      contentBasedDeduplication: true,
      fifoThroughputScope: 'MessageGroup',
    });
    expect(publishResponse.status).toBe(201);
    const published = (await publishResponse.json()) as { sequenceNumber: string | null };
    expect(published.sequenceNumber).toMatch(/^\d+$/);
  });

  it('should answer 409 for a second topic with the same name', async () => {
    const name = uniqueName(NAME_PREFIX);
    await createTopic({ name });

    const response = await sendJson('/api/sns/topics', 'POST', { name });

    expect(response.status).toBe(409);
  });

  it('should update attributes one at a time and replace the tags', async () => {
    // Arrange
    const topicArn = await createTopic({
      name: uniqueName(NAME_PREFIX),
      tags: { team: 'checkout', env: 'dev' },
    });

    // Act
    const patchResponse = await sendJson(topicPath(topicArn), 'PATCH', {
      attributes: { DisplayName: 'Orders', TracingConfig: 'Active', MaximumMessageSize: '1024' },
    });
    const tagsResponse = await sendJson(`${topicPath(topicArn)}/tags`, 'PUT', {
      tags: { team: 'payments', owner: 'platform' },
    });
    const topic = await getTopic(topicArn);

    // Assert
    expect(patchResponse.status).toBe(204);
    expect(tagsResponse.status).toBe(204);
    expect(topic).toMatchObject({
      displayName: 'Orders',
      tracingConfig: 'Active',
      maximumMessageSize: 1024,
      tags: { team: 'payments', owner: 'platform' },
    });
  });

  it('should deliver only messages that match the filter policy to an SQS queue', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const topicArn = await createTopic({ name });
    const queueArn = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${name}`;
    const queueResponse = await sendJson('/api/sqs/queues', 'POST', {
      name,
      attributes: { Policy: queuePolicyAllowing(queueArn, topicArn) },
    });
    expect(queueResponse.status).toBe(201);
    createdQueueNames.push(name);
    const subscribeResponse = await sendJson('/api/sns/subscriptions', 'POST', {
      topicArn,
      protocol: 'sqs',
      endpoint: queueArn,
      attributes: { RawMessageDelivery: 'true', FilterPolicy: '{"kind":["match"]}' },
    });
    expect(subscribeResponse.status).toBe(201);
    const { arn: subscriptionArn } = (await subscribeResponse.json()) as { arn: string };

    // Act
    for (const kind of ['other', 'match']) {
      const publishResponse = await sendJson(`${topicPath(topicArn)}/publish`, 'POST', {
        message: `${kind} message`,
        attributes: [{ name: 'kind', type: 'String', value: kind }],
      });
      expect(publishResponse.status).toBe(201);
    }
    const firstBodies = await receiveBodies(name, RECEIVE_WAIT_SECONDS);
    const laterBodies = await receiveBodies(name, SETTLE_WAIT_SECONDS);

    // Assert
    expect([...firstBodies, ...laterBodies]).toEqual(['match message']);
    const detailResponse = await app.request(subscriptionPath(subscriptionArn));
    const { subscription } = (await detailResponse.json()) as { subscription: SubscriptionDetail };
    expect(subscription).toMatchObject({
      status: 'Confirmed',
      protocol: 'sqs',
      endpoint: queueArn,
      rawMessageDelivery: true,
      filterPolicy: '{"kind":["match"]}',
      filterPolicyScope: 'MessageAttributes',
    });
  });

  it('should let the topic send to a queue that has no policy when the subscribe asks', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const topicArn = await createTopic({ name });
    const queueArn = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${name}`;
    expect((await sendJson('/api/sqs/queues', 'POST', { name })).status).toBe(201);
    createdQueueNames.push(name);

    // Act
    const subscribeResponse = await sendJson('/api/sns/subscriptions', 'POST', {
      topicArn,
      protocol: 'sqs',
      endpoint: queueArn,
      attributes: { RawMessageDelivery: 'true' },
      allowQueueAccess: true,
    });
    const publishResponse = await sendJson(`${topicPath(topicArn)}/publish`, 'POST', {
      message: 'allowed',
    });

    // Assert
    expect(subscribeResponse.status).toBe(201);
    expect(publishResponse.status).toBe(201);
    expect(await receiveBodies(name, RECEIVE_WAIT_SECONDS)).toEqual(['allowed']);
  });

  it(
    'should let the topic invoke a Lambda function when the subscribe asks and deliver to it',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      const topicArn = await createTopic({ name });
      createdFunctionNames.push(name);
      const functionArn = await createLoggingFunction(name);
      const marker = uniqueName(`${NAME_PREFIX}-marker`);

      // Act
      const subscribeResponse = await sendJson('/api/sns/subscriptions', 'POST', {
        topicArn,
        protocol: 'lambda',
        endpoint: functionArn,
        allowFunctionInvoke: true,
      });
      const publishResponse = await sendJson(`${topicPath(topicArn)}/publish`, 'POST', {
        message: marker,
      });
      const delivered = await waitForLogMessage(name, marker);

      // Assert
      expect(subscribeResponse.status).toBe(201);
      expect(publishResponse.status).toBe(201);
      expect(delivered).toBe(true);
      expect(await functionStatementIds(name)).toEqual([`playground-sns-${name}`]);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should list an email subscription as pending without an ARN', async () => {
    // Arrange
    const topicArn = await createTopic({ name: uniqueName(NAME_PREFIX) });

    // Act
    const subscribeResponse = await sendJson('/api/sns/subscriptions', 'POST', {
      topicArn,
      protocol: 'email',
      endpoint: 'test@example.com',
    });
    const { arn } = (await subscribeResponse.json()) as { arn: string };
    const listResponse = await app.request(`${topicPath(topicArn)}/subscriptions`);
    const detailResponse = await app.request(subscriptionPath(arn));

    // Assert
    expect(subscribeResponse.status).toBe(201);
    const { subscriptions } = (await listResponse.json()) as {
      subscriptions: SubscriptionSummary[];
    };
    expect(subscriptions).toEqual([
      expect.objectContaining({ arn: null, id: null, status: 'Pending confirmation' }),
    ]);
    const { subscription } = (await detailResponse.json()) as { subscription: SubscriptionDetail };
    expect(subscription.status).toBe('Pending confirmation');
  });

  it('should delete a confirmed subscription and then answer 404 for it', async () => {
    // Arrange
    const topicArn = await createTopic({ name: uniqueName(NAME_PREFIX) });
    const subscribeResponse = await sendJson('/api/sns/subscriptions', 'POST', {
      topicArn,
      protocol: 'lambda',
      endpoint: `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:lc-sns-handler`,
    });
    const { arn } = (await subscribeResponse.json()) as { arn: string };

    // Act
    const deleteResponse = await app.request(subscriptionPath(arn), { method: 'DELETE' });
    const secondDeleteResponse = await app.request(subscriptionPath(arn), { method: 'DELETE' });

    // Assert
    expect(deleteResponse.status).toBe(204);
    expect(secondDeleteResponse.status).toBe(404);
  });
});
