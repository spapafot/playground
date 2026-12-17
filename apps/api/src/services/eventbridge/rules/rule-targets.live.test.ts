import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { CreatedRule, RuleDetail } from './rule-service.js';

const DELIVERY_TIMEOUT_MS = 40_000;
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 40;
const RULES_PATH = '/api/eventbridge/buses/default/rules';

describeLive('Rule targets against the live emulator', () => {
  const app = liveApp();
  const live = createEventBridgeLiveHelpers(app);
  const prefix = uniqueName('lc-evt-target');
  const queueName = `${prefix}-queue`;
  const deadLetterName = `${prefix}-dlq`;
  const logGroupName = `/aws/events/${prefix}`;
  const rulePath = `${RULES_PATH}/${prefix}`;
  let queueArn = '';
  let deadLetterQueueArn = '';
  let roleArn = '';

  const rule = (targets: object[]) => ({
    state: 'ENABLED',
    eventPattern: JSON.stringify({ source: [prefix] }),
    targets,
  });

  const sendEvent = (detail: object) =>
    live.sendJson('POST', '/api/eventbridge/events', {
      entries: [
        {
          eventBusName: 'default',
          source: prefix,
          detailType: 'OrderCreated',
          detail: JSON.stringify(detail),
        },
      ],
    });

  async function waitForLogEvent(text: string): Promise<boolean> {
    const path = `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}/events`;
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const { events } = await live.sendJson<{ events: Array<{ message: string }> }>('GET', path);
      if (events.some(({ message }) => message.includes(text))) return true;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    return false;
  }

  beforeAll(async () => {
    queueArn = await live.createQueue(queueName);
    deadLetterQueueArn = await live.createQueue(deadLetterName);
    roleArn = await live.createRole(prefix, 'events', { targetArns: [queueArn] });
  });

  afterAll(async () => {
    await live.send('DELETE', rulePath);
    await live.deleteQueue(queueName);
    await live.deleteQueue(deadLetterName);
    await live.deleteRole(prefix);
    await live.send('DELETE', `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`);
  });

  it(
    'should reach a queue as the execution role, with a transformed input',
    async () => {
      // Arrange
      const created = await live.sendJson<CreatedRule>(
        'POST',
        RULES_PATH,
        {
          name: prefix,
          ...rule([
            {
              arn: queueArn,
              roleArn,
              input: {
                type: 'transformer',
                paths: { id: '$.detail.id' },
                template: '{"order": <id>, "rule": <aws.events.rule-name>}',
              },
              maximumRetryAttempts: 0,
              maximumEventAgeInSeconds: 60,
            },
          ]),
        },
        201,
      );
      expect(created.targetError).toBeNull();

      // Act
      await sendEvent({ id: 7 });
      const messages = await live.receiveMessages(queueName);

      // Assert
      expect(messages.map(({ body }) => JSON.parse(body) as unknown)).toEqual([
        { order: 7, rule: prefix },
      ]);
    },
    DELIVERY_TIMEOUT_MS,
  );

  it(
    'should send part of the event to a queue and the event to a log group',
    async () => {
      // Arrange
      const region = queueArn.split(':')[3] ?? '';
      const accountId = queueArn.split(':')[4] ?? '';
      const logGroupArn = `arn:aws:logs:${region}:${accountId}:log-group:${logGroupName}`;
      await live.sendJson(
        'PUT',
        rulePath,
        rule([
          { id: 'Target1', arn: queueArn, input: { type: 'path', path: '$.detail' } },
          { arn: logGroupArn },
        ]),
      );

      // Act
      await sendEvent({ id: 8 });

      // Assert (the message of the first test may still be in the queue)
      const { rule: saved } = await live.sendJson<{ rule: RuleDetail }>('GET', rulePath);
      expect(saved.targets).toMatchObject([
        { id: 'Target1', kind: 'sqs', roleArn: null, input: { type: 'path', path: '$.detail' } },
        { id: 'Target2', kind: 'logs', input: null },
      ]);
      expect(await waitForLogEvent('"id":8')).toBe(true);
      const messages = await live.receiveMessages(queueName);
      expect(messages.map(({ body }) => body)).toContain('{"id":8}');
    },
    DELIVERY_TIMEOUT_MS,
  );

  it(
    'should put an event that cannot be delivered in the dead-letter queue',
    async () => {
      // Arrange
      await live.sendJson(
        'PUT',
        rulePath,
        rule([
          {
            arn: `${queueArn}-missing`,
            roleArn,
            input: { type: 'constant', text: '{"constant":true}' },
            maximumRetryAttempts: 0,
            deadLetterQueueArn,
          },
        ]),
      );

      // Act
      await sendEvent({ id: 9 });
      const messages = await live.receiveMessages(deadLetterName);

      // Assert
      expect(messages).toHaveLength(1);
    },
    DELIVERY_TIMEOUT_MS,
  );
});
