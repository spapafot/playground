import { describe, expect, it, vi } from 'vitest';
import { createSnsRoutes } from './routes.js';
import type { SnsService } from './sns-service.js';
import { createTestContext } from './sns-test-context.js';

const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:orders';
const FIFO_TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:payments.fifo';

function createServiceStub() {
  return {
    createTopic: vi.fn().mockResolvedValue(TOPIC_ARN),
    updateTopic: vi.fn().mockResolvedValue(undefined),
    publish: vi.fn().mockResolvedValue({ messageId: 'message-1', sequenceNumber: null }),
    createSubscription: vi.fn().mockResolvedValue(`${TOPIC_ARN}:id`),
    confirmSubscription: vi.fn().mockResolvedValue(`${TOPIC_ARN}:id`),
    getTopic: vi.fn().mockResolvedValue({ arn: TOPIC_ARN }),
  };
}

function createApp(service = createServiceStub()) {
  const routes = createSnsRoutes(service as unknown as SnsService, createTestContext());
  return { service, routes };
}

const HTTP_NO_CONTENT = 204;

async function call(
  routes: ReturnType<typeof createSnsRoutes>,
  path: string,
  method: string,
  body: unknown,
) {
  const response = await routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody };
}

function topicPath(topicArn: string): string {
  return `/topics/${encodeURIComponent(topicArn)}`;
}

describe('SNS routes', () => {
  describe('POST /topics', () => {
    it('should create a topic and answer 201 with its ARN', async () => {
      const { routes, service } = createApp();

      const response = await call(routes, '/topics', 'POST', {
        name: 'orders',
        attributes: { DisplayName: 'Orders' },
      });

      expect(response).toEqual({ status: 201, body: { arn: TOPIC_ARN } });
      expect(service.createTopic).toHaveBeenCalledWith({
        name: 'orders',
        attributes: { DisplayName: 'Orders' },
      });
    });

    it.each([
      ['a name with spaces', { name: 'my topic' }],
      ['an empty name', { name: '' }],
      ['an unknown attribute', { name: 'orders', attributes: { Unknown: 'x' } }],
      ['an invalid tracing mode', { name: 'orders', attributes: { TracingConfig: 'On' } }],
    ])('should answer 400 for %s', async (_case, body) => {
      const { routes, service } = createApp();

      const response = await call(routes, '/topics', 'POST', body);

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(service.createTopic).not.toHaveBeenCalled();
    });
  });

  describe('delivery status logging', () => {
    it('should accept the logging attributes of every protocol on create and edit', async () => {
      // Arrange
      const { routes, service } = createApp();
      const attributes = {
        SQSSuccessFeedbackRoleArn: 'arn:aws:iam::000000000000:role/SNSSuccessFeedback',
        SQSSuccessFeedbackSampleRate: '100',
        FirehoseFailureFeedbackRoleArn: 'arn:aws:iam::000000000000:role/SNSFailureFeedback',
      };

      // Act
      const created = await call(routes, '/topics', 'POST', { name: 'orders', attributes });
      const updated = await call(routes, topicPath(TOPIC_ARN), 'PATCH', { attributes });

      // Assert
      expect([created.status, updated.status]).toEqual([201, 204]);
      expect(service.createTopic).toHaveBeenCalledWith({ name: 'orders', attributes });
      expect(service.updateTopic).toHaveBeenCalledWith(TOPIC_ARN, { attributes });
    });
  });

  describe('POST /topics/:arn/confirm-subscription', () => {
    it('should confirm with the token and answer the ARN', async () => {
      // Arrange
      const { routes, service } = createApp();

      // Act
      const response = await call(routes, `${topicPath(TOPIC_ARN)}/confirm-subscription`, 'POST', {
        token: 'abc',
      });

      // Assert
      expect(response).toEqual({ status: 200, body: { arn: `${TOPIC_ARN}:id` } });
      expect(service.confirmSubscription).toHaveBeenCalledWith(TOPIC_ARN, 'abc');
    });
  });

  describe('PATCH /topics/:arn', () => {
    it('should pass the decoded ARN and the editable attributes to the service', async () => {
      const { routes, service } = createApp();

      const input = {
        attributes: { ContentBasedDeduplication: 'true', DisplayName: 'Payments' },
        tags: { team: 'a' },
        loaded: { policy: '{}', deliveryPolicy: null, tags: {} },
      };

      const response = await call(routes, topicPath(FIFO_TOPIC_ARN), 'PATCH', input);

      expect(response.status).toBe(204);
      expect(service.updateTopic).toHaveBeenCalledWith(FIFO_TOPIC_ARN, input);
    });

    it('should answer 400 for content-based deduplication on a Standard topic', async () => {
      const { routes, service } = createApp();

      const response = await call(routes, topicPath(TOPIC_ARN), 'PATCH', {
        attributes: { ContentBasedDeduplication: 'true' },
      });

      expect(response.status).toBe(400);
      expect(service.updateTopic).not.toHaveBeenCalled();
    });

    it('should answer 400 for an attribute that cannot be edited', async () => {
      const { routes } = createApp();

      const response = await call(routes, topicPath(TOPIC_ARN), 'PATCH', {
        attributes: { FifoTopic: 'true' },
      });

      expect(response.status).toBe(400);
    });
  });

  describe('POST /topics/:arn/publish', () => {
    it('should answer 201 with the message ID', async () => {
      const { routes, service } = createApp();

      const response = await call(routes, `${topicPath(TOPIC_ARN)}/publish`, 'POST', {
        message: 'hello',
        attributes: [{ name: 'count', type: 'Number', value: '3' }],
      });

      expect(response).toEqual({
        status: 201,
        body: { messageId: 'message-1', sequenceNumber: null },
      });
      expect(service.publish).toHaveBeenCalledWith(TOPIC_ARN, {
        message: 'hello',
        attributes: [{ name: 'count', type: 'Number', value: '3' }],
      });
    });

    it.each([
      ['an empty message', { message: '' }],
      [
        'a custom payload without a default entry',
        { message: '{"sqs":"x"}', messageStructure: 'json' },
      ],
      [
        'a Number attribute that is not a number',
        { message: 'x', attributes: [{ name: 'n', type: 'Number', value: 'abc' }] },
      ],
      [
        'a String.Array attribute that is not an array',
        { message: 'x', attributes: [{ name: 'a', type: 'String.Array', value: 'a,b' }] },
      ],
      [
        'a Binary attribute that is not base64',
        { message: 'x', attributes: [{ name: 'b', type: 'Binary', value: 'not base64!' }] },
      ],
      ['a subject over 100 characters', { message: 'x', subject: 'a'.repeat(101) }],
    ])('should answer 400 for %s', async (_case, body) => {
      const { routes, service } = createApp();

      const response = await call(routes, `${topicPath(TOPIC_ARN)}/publish`, 'POST', body);

      expect(response.status).toBe(400);
      expect(service.publish).not.toHaveBeenCalled();
    });
  });

  describe('POST /subscriptions', () => {
    it('should create a subscription and answer 201 with its ARN', async () => {
      const { routes, service } = createApp();

      const response = await call(routes, '/subscriptions', 'POST', {
        topicArn: TOPIC_ARN,
        protocol: 'sqs',
        endpoint: 'arn:aws:sqs:us-east-1:000000000000:orders-queue',
        attributes: { RawMessageDelivery: 'true', FilterPolicyScope: 'MessageBody' },
      });

      expect(response).toEqual({ status: 201, body: { arn: `${TOPIC_ARN}:id` } });
      expect(service.createSubscription).toHaveBeenCalledOnce();
    });

    it('should pass the invoke permission flag on for a Lambda function endpoint', async () => {
      // Arrange
      const { routes, service } = createApp();
      const body = {
        topicArn: TOPIC_ARN,
        protocol: 'lambda',
        endpoint: 'arn:aws:lambda:us-east-1:000000000000:function:orders-handler',
        allowFunctionInvoke: true,
      };

      // Act
      const response = await call(routes, '/subscriptions', 'POST', body);

      // Assert
      expect(response.status).toBe(201);
      expect(service.createSubscription).toHaveBeenCalledWith(body);
    });

    it.each([
      ['an unknown protocol', { topicArn: TOPIC_ARN, protocol: 'pigeon', endpoint: 'x' }],
      ['a missing endpoint', { topicArn: TOPIC_ARN, protocol: 'email', endpoint: '' }],
      ['a topic that is not an ARN', { topicArn: 'orders', protocol: 'email', endpoint: 'a@b.c' }],
      [
        'a Lambda endpoint that is not a function ARN',
        { topicArn: TOPIC_ARN, protocol: 'lambda', endpoint: 'orders-handler' },
      ],
      [
        'an invalid filter policy scope',
        {
          topicArn: TOPIC_ARN,
          protocol: 'sqs',
          endpoint: 'x',
          attributes: { FilterPolicyScope: 'All' },
        },
      ],
    ])('should answer 400 for %s', async (_case, body) => {
      const { routes, service } = createApp();

      const response = await call(routes, '/subscriptions', 'POST', body);

      expect(response.status).toBe(400);
      expect(service.createSubscription).not.toHaveBeenCalled();
    });
  });
});
