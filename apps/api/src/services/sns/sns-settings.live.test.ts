import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../test/live-lambda.js';
import type { DeliveryLoggingRoles } from './delivery-logging/delivery-logging.js';
import type { TopicIntegration } from './integrations/integrations-service.js';
import type { PlatformApplication, PlatformEndpoint } from './mobile-push/mobile-push-service.js';
import type { SmsPreferences } from './sms/sms-service.js';
import type { SubscriptionDetail, SubscriptionSummary, TopicDetail } from './sns-service.js';

const NAME_PREFIX = 'lc-evt-sns';
const ACCOUNT_ID = '000000000000';
const REGION = 'us-east-1';
const POLL_ATTEMPTS = 40;
const POLL_INTERVAL_MS = 250;
const RECEIVE_WAIT_SECONDS = 3;
const ARCHIVE_RETENTION_DAYS = 3;
// Firebase accepts only keys of this form
const FIREBASE_API_KEY = `AIza${'x'.repeat(35)}`;

const app = liveApp();
const createdPaths: string[] = [];
const createdFunctionNames: string[] = [];
const { createLoggingFunction, deleteLoggingFunction, waitForLogMessage } =
  createLiveLambdaHelpers(app);

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

async function createArn(path: string, body: unknown): Promise<string> {
  const response = await sendJson(path, 'POST', body);
  expect(response.status).toBe(201);
  return ((await response.json()) as { arn: string }).arn;
}

function topicPath(topicArn: string): string {
  return `/api/sns/topics/${encodeURIComponent(topicArn)}`;
}

function subscriptionPath(subscriptionArn: string): string {
  return `/api/sns/subscriptions/${encodeURIComponent(subscriptionArn)}`;
}

async function createTopic(name: string, attributes?: Record<string, string>): Promise<string> {
  const arn = await createArn('/api/sns/topics', { name, attributes });
  createdPaths.unshift(topicPath(arn));
  return arn;
}

async function createQueue(name: string, attributes?: Record<string, string>): Promise<string> {
  const response = await sendJson('/api/sqs/queues', 'POST', { name, attributes });
  expect(response.status).toBe(201);
  createdPaths.push(`/api/sqs/queues/${name}`);
  return `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:${name}`;
}

async function receiveBodies(queueName: string): Promise<string[]> {
  const response = await sendJson(`/api/sqs/queues/${queueName}/receive`, 'POST', {
    maxMessages: 10,
    waitTimeSeconds: RECEIVE_WAIT_SECONDS,
  });
  const { messages } = (await response.json()) as { messages: Array<{ body: string }> };
  return messages.map((message) => message.body);
}

async function pollFor<Value>(read: () => Promise<Value | undefined>): Promise<Value | undefined> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  return undefined;
}

async function readLogMessages(logGroupName: string): Promise<string[]> {
  const response = await app.request(
    `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}/events`,
  );
  if (!response.ok) return [];
  const { events } = (await response.json()) as { events: Array<{ message: string }> };
  return events.map((event) => event.message);
}

afterAll(async () => {
  for (const path of createdPaths) {
    await app.request(path, { method: 'DELETE' });
  }
  for (const functionName of createdFunctionNames) {
    await deleteLoggingFunction(functionName);
  }
});

describeLive('SNS settings against the live emulator', () => {
  it('should write delivery status logs with the roles the console creates', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const rolesResponse = await sendJson('/api/sns/delivery-logging-roles', 'POST', {});
    const { roles } = (await rolesResponse.json()) as { roles: DeliveryLoggingRoles };
    const topicArn = await createTopic(name, {
      SQSSuccessFeedbackRoleArn: roles.successRoleArn,
      SQSSuccessFeedbackSampleRate: '100',
      SQSFailureFeedbackRoleArn: roles.failureRoleArn,
    });
    const queueArn = await createQueue(name);
    await createArn('/api/sns/subscriptions', {
      topicArn,
      protocol: 'sqs',
      endpoint: queueArn,
      allowQueueAccess: true,
    });

    // Act
    await sendJson(`${topicPath(topicArn)}/publish`, 'POST', { message: 'logged' });
    const logGroupName = `sns/${REGION}/${ACCOUNT_ID}/${name}`;
    const logMessage = await pollFor(async () => (await readLogMessages(logGroupName))[0]);
    const { topic } = await readJson<{ topic: TopicDetail }>(topicPath(topicArn));

    // Assert
    createdPaths.push(`/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
    expect(logMessage).toContain('SUCCESS');
    expect(topic.deliveryLogging).toEqual([
      {
        protocol: 'SQS',
        successRoleArn: roles.successRoleArn,
        failureRoleArn: roles.failureRoleArn,
        successSampleRate: 100,
      },
    ]);
  });

  it('should replay the archived messages of a FIFO topic', async () => {
    // Arrange
    const name = `${uniqueName(NAME_PREFIX)}.fifo`;
    const topicArn = await createTopic(name, {
      FifoTopic: 'true',
      ContentBasedDeduplication: 'true',
      ArchivePolicy: JSON.stringify({ MessageRetentionPeriod: ARCHIVE_RETENTION_DAYS }),
    });
    const { topic } = await readJson<{ topic: TopicDetail }>(topicPath(topicArn));
    await sendJson(`${topicPath(topicArn)}/publish`, 'POST', {
      message: 'archived',
      messageGroupId: 'group',
    });
    const queueArn = await createQueue(name, { FifoQueue: 'true' });
    const subscriptionArn = await createArn('/api/sns/subscriptions', {
      topicArn,
      protocol: 'sqs',
      endpoint: queueArn,
      attributes: { RawMessageDelivery: 'true' },
      allowQueueAccess: true,
    });

    // Act
    const replayResponse = await sendJson(subscriptionPath(subscriptionArn), 'PATCH', {
      attributes: {
        ReplayPolicy: JSON.stringify({
          PointType: 'Timestamp',
          StartingPoint: topic.archiveBeginsAt,
        }),
      },
    });
    const replayed = await receiveBodies(name);
    const { subscription } = await readJson<{ subscription: SubscriptionDetail }>(
      subscriptionPath(subscriptionArn),
    );
    const refusedDelete = await app.request(topicPath(topicArn), { method: 'DELETE' });
    const turnedOff = await sendJson(topicPath(topicArn), 'PATCH', {
      attributes: { ArchivePolicy: '{}' },
    });

    // Assert
    expect(topic.archiveRetentionDays).toBe(ARCHIVE_RETENTION_DAYS);
    expect(replayResponse.status).toBe(204);
    expect(replayed).toEqual(['archived']);
    expect(subscription.replayStatus).not.toBeNull();
    expect(refusedDelete.status).toBe(400);
    expect(turnedOff.status).toBe(204);
  });

  it(
    'should confirm an HTTPS subscription with the token the endpoint received',
    async () => {
      // Arrange
      const name = uniqueName(NAME_PREFIX);
      createdFunctionNames.push(name);
      await createLoggingFunction(name);
      const functionPath = `/api/lambda/functions/${name}`;
      const urlResponse = await sendJson(`${functionPath}/url`, 'PUT', { authType: 'NONE' });
      const { functionUrl } = (await urlResponse.json()) as {
        functionUrl: { functionUrl: string };
      };
      await sendJson(`${functionPath}/policy/statements`, 'POST', {
        statementId: 'invoke',
        principal: '*',
        action: 'lambda:InvokeFunction',
      });
      const topicArn = await createTopic(name);
      await createArn('/api/sns/subscriptions', {
        topicArn,
        protocol: 'https',
        endpoint: functionUrl.functionUrl,
      });
      const confirmation = await pollFor(async () =>
        (await readLogMessages(`/aws/lambda/${name}`)).find((message) =>
          message.includes('SubscriptionConfirmation'),
        ),
      );
      // Lambda writes the time, request ID and level in front of the logged event
      const event = confirmation?.slice(confirmation.indexOf('{')) ?? '{}';
      const { body } = JSON.parse(event) as { body: string };
      const { Token: token } = JSON.parse(body) as { Token: string };

      // Act
      const response = await sendJson(`${topicPath(topicArn)}/confirm-subscription`, 'POST', {
        token,
      });
      await sendJson(`${topicPath(topicArn)}/publish`, 'POST', { message: `${name}-delivered` });

      // Assert
      expect(response.status).toBe(200);
      const { subscriptions } = await readJson<{ subscriptions: SubscriptionSummary[] }>(
        `${topicPath(topicArn)}/subscriptions`,
      );
      expect(subscriptions.map((subscription) => subscription.status)).toEqual(['Confirmed']);
      expect(await waitForLogMessage(name, `${name}-delivered`)).toBe(true);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should answer 400 for a confirmation token that SNS did not send', async () => {
    const topicArn = await createTopic(uniqueName(NAME_PREFIX));

    const response = await sendJson(`${topicPath(topicArn)}/confirm-subscription`, 'POST', {
      token: 'not-a-token',
    });

    expect(response.status).toBe(400);
  });

  it('should list the rule that sends to a topic as an integration', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const topicArn = await createTopic(name);
    const ruleResponse = await sendJson('/api/eventbridge/buses/default/rules', 'POST', {
      name,
      eventPattern: '{"source":["lc-evt-sns"]}',
      state: 'ENABLED',
      targets: [{ arn: topicArn }],
    });
    createdPaths.push(`/api/eventbridge/buses/default/rules/${name}`);

    // Act
    const { integrations } = await readJson<{ integrations: TopicIntegration[] }>(
      `${topicPath(topicArn)}/integrations`,
    );

    // Assert
    expect(ruleResponse.status).toBe(201);
    expect(integrations).toEqual([{ type: 'rule', name, parent: 'default' }]);
  });

  it('should create a platform application, add a device and delete both', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const topicArn = await createTopic(name);
    const applicationArn = await createArn('/api/sns/platform-applications', {
      name,
      platform: 'GCM',
      credential: FIREBASE_API_KEY,
    });
    const applicationPath = `/api/sns/platform-applications/${encodeURIComponent(applicationArn)}`;

    // Act
    await sendJson(applicationPath, 'PATCH', {
      eventTopics: {
        endpointCreated: topicArn,
        endpointUpdated: null,
        endpointDeleted: null,
      },
    });
    const endpointArn = await createArn(`${applicationPath}/endpoints`, {
      token: 'device-1',
      userData: 'tablet',
    });
    const endpointPath = `/api/sns/platform-endpoints/${encodeURIComponent(endpointArn)}`;
    const updateResponse = await sendJson(endpointPath, 'PATCH', { enabled: false });
    const eventsResponse = await sendJson(applicationPath, 'PATCH', {
      eventTopics: { endpointDeleted: topicArn },
    });
    const { platformApplication } = await readJson<{ platformApplication: PlatformApplication }>(
      applicationPath,
    );
    const { endpoints } = await readJson<{ endpoints: PlatformEndpoint[] }>(
      `${applicationPath}/endpoints`,
    );
    const endpointDelete = await app.request(endpointPath, { method: 'DELETE' });
    const secondEndpointDelete = await app.request(endpointPath, { method: 'DELETE' });
    const applicationDelete = await app.request(applicationPath, { method: 'DELETE' });
    const afterDelete = await app.request(applicationPath);

    // Assert
    expect(platformApplication).toMatchObject({ name, platform: 'GCM', enabled: true });
    expect(eventsResponse.status).toBe(204);
    expect(platformApplication.eventTopics).toEqual({
      endpointCreated: topicArn,
      endpointUpdated: null,
      endpointDeleted: topicArn,
    });
    expect(updateResponse.status).toBe(204);
    expect(endpoints).toEqual([
      expect.objectContaining({ token: 'device-1', userData: 'tablet', enabled: false }),
    ]);
    expect([endpointDelete.status, secondEndpointDelete.status]).toEqual([204, 404]);
    expect([applicationDelete.status, afterDelete.status]).toEqual([204, 404]);
  });

  it('should store the SMS preferences and clear the empty ones', async () => {
    // Arrange
    const preferences = {
      defaultMessageType: 'Transactional',
      defaultSenderId: 'LCEVT',
      monthlySpendLimit: 5,
      deliveryStatusRoleArn: '',
      successSampleRate: 10,
      usageReportBucket: '',
    };

    // Act
    await sendJson('/api/sns/sms-preferences', 'PUT', preferences);
    const saved = await readJson<{ smsPreferences: SmsPreferences }>('/api/sns/sms-preferences');
    await sendJson('/api/sns/sms-preferences', 'PUT', { ...preferences, defaultSenderId: '' });
    const cleared = await readJson<{ smsPreferences: SmsPreferences }>('/api/sns/sms-preferences');
    await sendJson('/api/sns/sms-preferences', 'PUT', { monthlySpendLimit: 7 });
    const changed = await readJson<{ smsPreferences: SmsPreferences }>('/api/sns/sms-preferences');

    // Assert
    expect(saved.smsPreferences).toMatchObject({
      defaultMessageType: 'Transactional',
      defaultSenderId: 'LCEVT',
      monthlySpendLimit: '5',
      successSampleRate: '10',
      usageReportBucket: null,
    });
    expect(cleared.smsPreferences.defaultSenderId).toBeNull();
    expect(changed.smsPreferences).toEqual({ ...cleared.smsPreferences, monthlySpendLimit: '7' });
  });
});
