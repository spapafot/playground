import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  PutMetricDataCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  SNSClient,
  SubscribeCommand,
} from '@aws-sdk/client-sns';
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  ReceiveMessageCommand,
  SetQueueAttributesCommand,
} from '@aws-sdk/client-sqs';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AlarmHistoryEntry, AlarmSummary } from './alarms-service.js';

const HTTP_NO_CONTENT = 204;
// Since release 1.0.1111 the emulator evaluates alarms on each whole minute, not right after
// PutMetricAlarm, so a state change can take up to a minute
const STATE_DEADLINE_MS = 75_000;
const POLL_INTERVAL_MS = 500;
const RECEIVE_WAIT_SECONDS = 2;
const TEST_TIMEOUT_MS = 100_000;
const BREACHING_VALUE = 50;
const THRESHOLD = 10;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getCloudWatchClient = clients.provider(
  'cloudwatch-alarms-live-seed',
  (baseConfig) => new CloudWatchClient(baseConfig),
);
const getSnsClient = clients.provider(
  'cloudwatch-alarms-live-sns',
  (baseConfig) => new SNSClient(baseConfig),
);

const createdAlarmNames: string[] = [];
const createdTopicArns: string[] = [];
const createdQueueUrls: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function alarmPath(name: string): string {
  return `/api/cloudwatch/alarms/${encodeURIComponent(name)}`;
}

async function getAlarm(name: string): Promise<AlarmSummary> {
  const response = await app.request(alarmPath(name));
  expect(response.status).toBe(200);
  return ((await response.json()) as { alarm: AlarmSummary }).alarm;
}

async function waitForState(name: string, state: string): Promise<AlarmSummary> {
  const deadline = Date.now() + STATE_DEADLINE_MS;
  let alarm = await getAlarm(name);
  while (alarm.state !== state && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    alarm = await getAlarm(name);
  }
  return alarm;
}

/** A topic whose messages land in a queue, so a delivered alarm notification can be read. */
async function createNotifiedQueue(): Promise<{ topicArn: string; queueUrl: string }> {
  const name = uniqueName('lc-cw');
  const { TopicArn: topicArn = '' } = await getSnsClient().send(
    new CreateTopicCommand({ Name: name }),
  );
  createdTopicArns.push(topicArn);
  const { QueueUrl: queueUrl = '' } = await clients
    .sqs()
    .send(new CreateQueueCommand({ QueueName: name }));
  createdQueueUrls.push(queueUrl);
  const attributes = await clients
    .sqs()
    .send(new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['QueueArn'] }));
  const queueArn = attributes.Attributes?.QueueArn ?? '';
  // SNS delivers only to queues whose policy allows the topic
  await clients.sqs().send(
    new SetQueueAttributesCommand({
      QueueUrl: queueUrl,
      Attributes: {
        Policy: JSON.stringify({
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
        }),
      },
    }),
  );
  await getSnsClient().send(
    new SubscribeCommand({ TopicArn: topicArn, Protocol: 'sqs', Endpoint: queueArn }),
  );
  return { topicArn, queueUrl };
}

async function receiveMessageBodies(queueUrl: string): Promise<string[]> {
  const deadline = Date.now() + STATE_DEADLINE_MS;
  while (Date.now() < deadline) {
    const response = await clients
      .sqs()
      .send(
        new ReceiveMessageCommand({ QueueUrl: queueUrl, WaitTimeSeconds: RECEIVE_WAIT_SECONDS }),
      );
    if (response.Messages?.length) return response.Messages.map((message) => message.Body ?? '');
  }
  return [];
}

afterAll(async () => {
  if (createdAlarmNames.length > 0) {
    await getCloudWatchClient().send(new DeleteAlarmsCommand({ AlarmNames: createdAlarmNames }));
  }
  for (const topicArn of createdTopicArns) {
    await getSnsClient().send(new DeleteTopicCommand({ TopicArn: topicArn }));
  }
  for (const queueUrl of createdQueueUrls) {
    await clients.sqs().send(new DeleteQueueCommand({ QueueUrl: queueUrl }));
  }
});

describeLive('CloudWatch alarms against the emulator', () => {
  it(
    'should reach ALARM on breaching data and notify the SNS topic',
    async () => {
      // Arrange
      const namespace = `Playground/${uniqueName('lc-cw')}`;
      const name = uniqueName('lc-cw-alarm');
      const { topicArn, queueUrl } = await createNotifiedQueue();
      await getCloudWatchClient().send(
        new PutMetricDataCommand({
          Namespace: namespace,
          MetricData: [{ MetricName: 'Load', Value: BREACHING_VALUE, Timestamp: new Date() }],
        }),
      );

      // Act
      const createResponse = await sendJson('/api/cloudwatch/alarms', 'POST', {
        name,
        description: 'Playground live test',
        namespace,
        metricName: 'Load',
        dimensions: [],
        statistic: 'Average',
        period: 60,
        evaluationPeriods: 1,
        datapointsToAlarm: 1,
        threshold: THRESHOLD,
        comparisonOperator: 'GreaterThanThreshold',
        treatMissingData: 'missing',
        alarmActions: [topicArn],
        okActions: [],
        insufficientDataActions: [],
      });
      createdAlarmNames.push(name);

      // Assert
      expect(createResponse.status).toBe(201);
      const created = ((await createResponse.json()) as { alarm: AlarmSummary }).alarm;
      expect(created).toMatchObject({ name, alarmActions: [topicArn], threshold: THRESHOLD });
      expect((await waitForState(name, 'ALARM')).state).toBe('ALARM');
      const bodies = await receiveMessageBodies(queueUrl);
      expect(bodies.join('\n')).toContain(name);
      const historyResponse = await app.request(`${alarmPath(name)}/history`);
      const { items } = (await historyResponse.json()) as { items: AlarmHistoryEntry[] };
      expect(items.map((item) => item.type)).toContain('StateUpdate');
      const listResponse = await app.request('/api/cloudwatch/alarms?state=ALARM');
      const { alarms } = (await listResponse.json()) as { alarms: AlarmSummary[] };
      expect(alarms.map((alarm) => alarm.name)).toContain(name);
    },
    TEST_TIMEOUT_MS,
  );

  it('should refuse a second alarm of the same name, toggle actions and delete', async () => {
    // Arrange
    const name = uniqueName('lc-cw-alarm');
    const body = {
      name,
      namespace: `Playground/${uniqueName('lc-cw')}`,
      metricName: 'Load',
      dimensions: [{ name: 'Host', value: 'a' }],
      statistic: 'p90',
      period: 300,
      evaluationPeriods: 3,
      datapointsToAlarm: 2,
      threshold: THRESHOLD,
      comparisonOperator: 'LessThanThreshold',
      treatMissingData: 'notBreaching',
      alarmActions: [],
      okActions: [],
      insufficientDataActions: [],
    };
    expect((await sendJson('/api/cloudwatch/alarms', 'POST', body)).status).toBe(201);
    createdAlarmNames.push(name);

    // Act
    const duplicate = await sendJson('/api/cloudwatch/alarms', 'POST', body);
    const disabled = await sendJson(`${alarmPath(name)}/actions-enabled`, 'PUT', {
      enabled: false,
    });
    const alarm = await getAlarm(name);
    const deleted = await app.request(alarmPath(name), { method: 'DELETE' });
    const afterDelete = await app.request(alarmPath(name));

    // Assert
    expect(duplicate.status).toBe(409);
    expect(disabled.status).toBe(HTTP_NO_CONTENT);
    expect(alarm).toMatchObject({
      actionsEnabled: false,
      statistic: 'p90',
      datapointsToAlarm: 2,
      evaluationPeriods: 3,
      treatMissingData: 'notBreaching',
      dimensions: [{ name: 'Host', value: 'a' }],
    });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(afterDelete.status).toBe(404);
  });
});
