import {
  CreateDBInstanceCommand,
  DeleteDBInstanceCommand,
  DeleteEventSubscriptionCommand,
  DescribeDBInstancesCommand,
  RDSClient,
  RebootDBInstanceCommand,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  SNSClient,
  SubscribeCommand,
} from '@aws-sdk/client-sns';
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  ReceiveMessageCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CertificateDto } from './certificates-service.js';
import type { DashboardDto } from './dashboard-service.js';
import type { EventSubscriptionDto } from './event-subscriptions-service.js';
import type { OperationsEventDto } from './events-service.js';
import type { RecommendationDto } from './recommendations-service.js';

const NAME_PREFIX = 'lc-rds-operations';
const WAIT_SECONDS = 20;
const ROTATED_CA = 'rds-ca-rsa4096-g1';
const OVERRIDE_CA = 'rds-ca-ecc384-g1';
const SYSTEM_DEFAULT_CA = 'rds-ca-rsa2048-g1';
const CERTIFICATE_POLL_ATTEMPTS = 20;
const CERTIFICATE_POLL_INTERVAL_MS = 250;
const DELIVERY_TIMEOUT_MS = 30_000;
const RECEIVE_ATTEMPTS = 5;
const RECEIVE_WAIT_SECONDS = 2;

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-operations-live', (baseConfig) => new RDSClient(baseConfig));
const sns = clients.provider('rds-operations-live-sns', (baseConfig) => new SNSClient(baseConfig));
const sqs = clients.provider('rds-operations-live-sqs', (baseConfig) => new SQSClient(baseConfig));
const app = liveApp();

const instanceId = uniqueName(`${NAME_PREFIX}-db`);
const subscriptionName = uniqueName(`${NAME_PREFIX}-sub`);
let topicArn = '';

async function getJson<Body>(path: string): Promise<Body> {
  const response = await app.request(`/api/rds${path}`);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

/** Polls the seeded instance until its CA is `expected`; answers the last CA seen. */
async function waitForCertificate(expected: string): Promise<string | undefined> {
  let current: string | undefined;
  for (let attempt = 0; attempt < CERTIFICATE_POLL_ATTEMPTS; attempt += 1) {
    const described = await rds().send(
      new DescribeDBInstancesCommand({ DBInstanceIdentifier: instanceId }),
    );
    current = described.DBInstances?.[0]?.CACertificateIdentifier;
    if (current === expected) return current;
    await new Promise((resolve) => setTimeout(resolve, CERTIFICATE_POLL_INTERVAL_MS));
  }
  return current;
}

/** The texts of the notifications that reach the queue, until one holds `text`. */
async function receiveNotifications(QueueUrl: string, text: string): Promise<string[]> {
  const received: string[] = [];
  for (let attempt = 0; attempt < RECEIVE_ATTEMPTS; attempt += 1) {
    const { Messages } = await sqs().send(
      new ReceiveMessageCommand({
        QueueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: RECEIVE_WAIT_SECONDS,
      }),
    );
    for (const { Body = '{}' } of Messages ?? []) {
      received.push((JSON.parse(Body) as { Message: string }).Message);
    }
    if (received.some((message) => message.includes(text))) break;
  }
  return received;
}

function send(path: string, method: string, body?: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(`/api/rds${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

describeLive('RDS operations routes (live)', () => {
  beforeAll(async () => {
    topicArn =
      (await sns().send(new CreateTopicCommand({ Name: uniqueName(`${NAME_PREFIX}-topic`) })))
        .TopicArn ?? '';
    await rds().send(
      new CreateDBInstanceCommand({
        DBInstanceIdentifier: instanceId,
        Engine: 'postgres',
        DBInstanceClass: 'db.t3.micro',
        AllocatedStorage: 20,
        MasterUsername: 'postgres',
        MasterUserPassword: 'LcTest-Pass1',
      }),
    );
    await waitUntilDBInstanceAvailable(
      { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
      { DBInstanceIdentifier: instanceId },
    );
  });

  afterAll(async () => {
    await rds()
      .send(new DeleteEventSubscriptionCommand({ SubscriptionName: subscriptionName }))
      .catch(() => undefined);
    await rds()
      .send(
        new DeleteDBInstanceCommand({
          DBInstanceIdentifier: instanceId,
          SkipFinalSnapshot: true,
          DeleteAutomatedBackups: true,
        }),
      )
      .catch(() => undefined);
    if (topicArn) {
      await sns()
        .send(new DeleteTopicCommand({ TopicArn: topicArn }))
        .catch(() => undefined);
    }
  });

  it('should count the seeded DB instance on the dashboard', async () => {
    const { dashboard } = await getJson<{ dashboard: DashboardDto }>('/dashboard');

    expect(dashboard.dbInstances).toBeGreaterThanOrEqual(1);
    expect(dashboard.recentEvents).toBeGreaterThanOrEqual(1);
    expect(dashboard.quotas.map((quota) => quota.name)).toContain('DBInstances');
  });

  it('should list the instance creation event with a source that exists', async () => {
    const { events } = await getJson<{ events: OperationsEventDto[] }>('/events');

    expect(events).toContainEqual(
      expect.objectContaining({
        sourceId: instanceId,
        sourceType: 'db-instance',
        message: 'DB instance created',
        sourceExists: true,
      }),
    );
  });

  it('should offer the seeded instance and topic to a subscription', async () => {
    const { sources } = await getJson<{ sources: string[] }>(
      '/event-subscriptions/options/sources?sourceType=db-instance',
    );
    const { topics } = await getJson<{ topics: { arn: string }[] }>(
      '/event-subscriptions/options/sns-topics',
    );
    const { sourceTypes } = await getJson<{ sourceTypes: { sourceType: string }[] }>(
      '/event-subscriptions/options/source-types',
    );

    expect(sources).toContain(instanceId);
    expect(topics.map((topic) => topic.arn)).toContain(topicArn);
    expect(sourceTypes.map((entry) => entry.sourceType)).toEqual([
      'db-instance',
      'db-cluster',
      'db-snapshot',
      'db-cluster-snapshot',
      'db-parameter-group',
      'db-proxy',
      'zero-etl',
    ]);
  });

  it('should create, edit and delete an event subscription', async () => {
    // Create: every instance, every category
    const created = await send('/event-subscriptions', 'POST', {
      name: subscriptionName,
      snsTopicArn: topicArn,
      sourceType: 'db-instance',
      sourceIds: [],
      eventCategories: [],
      enabled: true,
    });
    expect(created.status).toBe(201);

    // Edit: the seeded instance only, two categories, disabled
    const edited = await send(`/event-subscriptions/${subscriptionName}`, 'PATCH', {
      snsTopicArn: topicArn,
      sourceType: 'db-instance',
      sourceIds: [instanceId],
      eventCategories: ['availability', 'notification'],
      enabled: false,
    });
    expect(edited.status).toBe(200);
    const { subscription } = await getJson<{ subscription: EventSubscriptionDto }>(
      `/event-subscriptions/${subscriptionName}`,
    );
    expect(subscription).toMatchObject({
      status: 'active',
      sourceIds: [instanceId],
      eventCategories: ['availability', 'notification'],
      enabled: false,
    });
    expect(subscription.createdTime).toMatch(/Z$/);

    // An edit that was opened before keeps them, and one that contradicts them is refused
    const loaded = { sourceType: 'db-instance', sourceIds: [], eventCategories: [] };
    const enabled = await send(`/event-subscriptions/${subscriptionName}`, 'PATCH', {
      enabled: true,
      loaded,
    });
    const refused = await send(`/event-subscriptions/${subscriptionName}`, 'PATCH', {
      eventCategories: ['backup'],
      loaded,
    });
    expect(((await enabled.json()) as { subscription: EventSubscriptionDto }).subscription).toEqual(
      expect.objectContaining({ enabled: true, sourceIds: [instanceId] }),
    );
    expect(refused.status).toBe(409);

    // Delete
    const deleted = await send(`/event-subscriptions/${subscriptionName}`, 'DELETE');
    expect(deleted.status).toBe(204);
    const missing = await send(`/event-subscriptions/${subscriptionName}`, 'GET');
    expect(missing.status).toBe(404);
  });

  it(
    'should publish the events of a DB instance to the topic of a subscription',
    async () => {
      // Arrange
      const name = uniqueName(`${NAME_PREFIX}-delivery`);
      const { QueueUrl = '' } = await sqs().send(new CreateQueueCommand({ QueueName: name }));
      const queueArn = `arn:aws:sqs:us-east-1:000000000000:${name}`;
      const Policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Service: 'sns.amazonaws.com' },
            Action: 'sqs:SendMessage',
            Resource: queueArn,
          },
        ],
      });
      await sqs().send(new SetQueueAttributesCommand({ QueueUrl, Attributes: { Policy } }));
      await sns().send(
        new SubscribeCommand({ TopicArn: topicArn, Protocol: 'sqs', Endpoint: queueArn }),
      );
      try {
        const created = await send('/event-subscriptions', 'POST', {
          name,
          snsTopicArn: topicArn,
          sourceType: 'db-instance',
          sourceIds: [instanceId],
          eventCategories: [],
          enabled: true,
        });

        // Act
        await rds().send(new RebootDBInstanceCommand({ DBInstanceIdentifier: instanceId }));
        const notifications = await receiveNotifications(QueueUrl, instanceId);

        // Assert
        expect(created.status).toBe(201);
        expect(notifications.some((message) => message.includes(instanceId))).toBe(true);
      } finally {
        await send(`/event-subscriptions/${name}`, 'DELETE');
        await sqs().send(new DeleteQueueCommand({ QueueUrl }));
        await waitUntilDBInstanceAvailable(
          { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
          { DBInstanceIdentifier: instanceId },
        );
      }
    },
    DELIVERY_TIMEOUT_MS,
  );

  it('should list the recommendations of the seeded instance', async () => {
    const { recommendations } = await getJson<{ recommendations: RecommendationDto[] }>(
      '/recommendations',
    );

    expect(recommendations).toContainEqual(
      expect.objectContaining({
        typeId: 'deletion-protection-turned-off',
        resource: { kind: 'instance', id: instanceId },
      }),
    );
  });

  it('should rotate the instance certificate immediately', async () => {
    const response = await send(`/certificates/db-instances/${instanceId}`, 'POST', {
      certificateId: ROTATED_CA,
      applyImmediately: true,
    });

    expect(response.status).toBe(204);
    // The emulator applies the change through "modifying", which settles in about 330 ms
    expect(await waitForCertificate(ROTATED_CA)).toBe(ROTATED_CA);
  });

  it('should override the default CA for new DB instances and remove the override', async () => {
    // Other sessions create instances too, so the override is removed at once
    try {
      const set = await send('/certificates/default', 'PUT', { certificateId: OVERRIDE_CA });
      expect(set.status).toBe(204);
      const { certificates } = await getJson<{ certificates: CertificateDto[] }>('/certificates');
      expect(certificates.find((certificate) => certificate.isDefaultForNewLaunches)).toMatchObject(
        { id: OVERRIDE_CA, customerOverride: true },
      );
    } finally {
      const removed = await send('/certificates/default', 'DELETE');
      expect(removed.status).toBe(204);
    }
    const { certificates } = await getJson<{ certificates: CertificateDto[] }>('/certificates');
    expect(certificates.find((certificate) => certificate.isDefaultForNewLaunches)?.id).toBe(
      SYSTEM_DEFAULT_CA,
    );
  });
});
