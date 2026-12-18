import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import type { BucketProperties } from '../properties/properties-service.js';
import { putTextObject, removeBuckets, sendS3 } from '../s3-live-test.js';

const RECEIVE_ATTEMPTS = 5;
const RECEIVE_WAIT_SECONDS = 2;

describeLive('S3 event notifications on the emulator', () => {
  const app = liveApp();
  const lambda = createLiveLambdaHelpers(app);
  const bucket = uniqueName('lc-s3b-event');
  const queueName = uniqueName('lc-s3b-queue');
  const topicName = uniqueName('lc-s3b-topic');
  const ruleName = uniqueName('lc-s3b-rule');
  const functionName = uniqueName('lc-s3b-fn');
  const path = `/buckets/${bucket}/event-notifications`;
  const arn = (service: string, name: string) =>
    `arn:aws:${service}:us-east-1:000000000000:${name}`;

  async function send(method: string, apiPath: string, body?: unknown): Promise<Response> {
    return app.request(`/api${apiPath}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  /** Reads the queue until a message mentions the text; other messages are dropped. */
  async function queueReceives(text: string): Promise<boolean> {
    for (let attempt = 0; attempt < RECEIVE_ATTEMPTS; attempt += 1) {
      const response = await send('POST', `/sqs/queues/${queueName}/receive`, {
        maxMessages: 10,
        waitTimeSeconds: RECEIVE_WAIT_SECONDS,
      });
      const { messages } = (await response.json()) as {
        messages: Array<{ body: string; receiptHandle: string }>;
      };
      for (const { receiptHandle } of messages) {
        await send('DELETE', `/sqs/queues/${queueName}/messages`, { receiptHandle });
      }
      if (messages.some((message) => message.body.includes(text))) return true;
    }
    return false;
  }

  function createNotification(name: string, prefix: string, destinationArn: string) {
    return sendS3(path, 'POST', {
      name,
      events: ['s3:ObjectCreated:*'],
      prefix,
      suffix: '.txt',
      destinationArn,
    });
  }

  beforeAll(async () => {
    await sendS3('/buckets', 'POST', { name: bucket });
    await send('POST', '/sqs/queues', { name: queueName });
  });

  afterAll(async () => {
    await removeBuckets([bucket]);
    await send('DELETE', `/eventbridge/buses/default/rules/${ruleName}`);
    await send('DELETE', `/sns/topics/${encodeURIComponent(arn('sns', topicName))}`);
    await send('DELETE', `/sqs/queues/${queueName}`);
    await lambda.deleteLoggingFunction(functionName);
  });

  it('should deliver to a queue whose policy did not mention S3 before', async () => {
    const created = await createNotification('to-queue', 'queue/', arn('sqs', queueName));
    await putTextObject(bucket, 'queue/order.txt', 'order');

    expect(created.status).toBe(201);
    expect(await queueReceives('queue/order.txt')).toBe(true);
  });

  it('should leave the policy of a queue as it was when S3 refuses the notification', async () => {
    const otherQueue = uniqueName('lc-s3b-queue');
    await send('POST', '/sqs/queues', { name: otherQueue });

    // Overlaps "to-queue": same events, prefix and suffix
    const refused = await createNotification('overlap', 'queue/', arn('sqs', otherQueue));
    const queue = await send('GET', `/sqs/queues/${otherQueue}`);
    const { queue: detail } = (await queue.json()) as {
      queue: { attributes: Record<string, string> };
    };
    await send('DELETE', `/sqs/queues/${otherQueue}`);

    expect(refused.status).toBe(400);
    expect(detail.attributes.Policy ?? '').not.toContain('playground-s3-');
  });

  it('should deliver through a topic', async () => {
    const topicArn = arn('sns', topicName);
    expect((await send('POST', '/sns/topics', { name: topicName, type: 'Standard' })).status).toBe(
      201,
    );
    await send('POST', '/sns/subscriptions', {
      topicArn,
      protocol: 'sqs',
      endpoint: arn('sqs', queueName),
      allowQueueAccess: true,
    });

    const created = await createNotification('to-topic', 'topic/', topicArn);
    await putTextObject(bucket, 'topic/order.txt', 'order');

    expect(created.status).toBe(201);
    expect(await queueReceives('topic/order.txt')).toBe(true);
  });

  it(
    'should deliver to a function',
    async () => {
      const functionArn = await lambda.createLoggingFunction(functionName);

      const created = await createNotification('to-function', 'function/', functionArn);
      await putTextObject(bucket, 'function/order.txt', 'order');

      expect(created.status).toBe(201);
      expect(await lambda.waitForLogMessage(functionName, 'function/order.txt')).toBe(true);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should send events to EventBridge once it is switched on', async () => {
    const rule = await send('POST', '/eventbridge/buses/default/rules', {
      name: ruleName,
      state: 'ENABLED',
      eventPattern: JSON.stringify({
        source: ['aws.s3'],
        detail: { bucket: { name: [bucket] } },
      }),
      targets: [{ arn: arn('sqs', queueName) }],
    });
    expect(rule.status).toBe(201);

    const switched = await sendS3(`/buckets/${bucket}/eventbridge`, 'PUT', { enabled: true });
    await putTextObject(bucket, 'bridge/order.txt', 'order');

    expect(switched.status).toBe(204);
    expect(await queueReceives('bridge/order.txt')).toBe(true);
  });

  it('should list, rename and delete notifications', async () => {
    const renamed = await sendS3(`${path}/to-queue`, 'PUT', {
      name: 'renamed',
      events: ['s3:ObjectRemoved:*'],
      destinationArn: arn('sqs', queueName),
    });
    const deleted = await sendS3(path, 'DELETE', { names: ['to-topic'] });

    expect([renamed.status, deleted.status]).toEqual([204, 204]);
    const { body } = await sendS3<BucketProperties>(`/buckets/${bucket}/properties`);
    expect(body.notifications).toMatchObject({
      value: {
        eventBridgeEnabled: true,
        eventNotifications: [{ name: 'renamed' }, { name: 'to-function' }].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      },
    });
  });

  it('should pass on why a missing queue is refused', async () => {
    const response = await createNotification('nowhere', 'x/', arn('sqs', 'lc-s3b-no-such-queue'));

    expect(response.status).toBe(404);
  });
});
