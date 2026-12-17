import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { EventBusDetail } from './bus-service.js';

const TEST_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 40;

describeLive('Event bus settings against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const prefix = uniqueName('lc-evt-bus');
  const queueName = `${prefix}-dlq`;
  const logGroupName = `/aws/vendedlogs/events/${prefix}`;
  const busPath = `/api/eventbridge/buses/${prefix}`;
  const logGroupPath = `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`;
  let queueArn = '';
  let keyArn = '';

  const getBus = async () =>
    (await live.sendJson<{ eventBus: EventBusDetail }>('GET', busPath)).eventBus;

  async function waitForLogEvent(text: string): Promise<boolean> {
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const { events } = await live.sendJson<{ events: Array<{ message: string }> }>(
        'GET',
        `${logGroupPath}/events`,
      );
      if (events.some(({ message }) => message.includes(text))) return true;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    return false;
  }

  beforeAll(async () => {
    queueArn = await live.createQueue(queueName);
    const accountId = queueArn.split(':')[4] ?? '';
    const { key } = await live.sendJson<{ key: { arn: string } }>(
      'POST',
      '/api/kms/keys',
      {
        alias: prefix,
        policy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { AWS: `arn:aws:iam::${accountId}:root` },
              Action: 'kms:*',
              Resource: '*',
            },
            {
              Effect: 'Allow',
              Principal: { Service: 'events.amazonaws.com' },
              Action: ['kms:DescribeKey', 'kms:GenerateDataKey', 'kms:Decrypt'],
              Resource: '*',
            },
          ],
        }),
      },
      201,
    );
    keyArn = key.arn;
    await live.sendJson(
      'POST',
      '/api/eventbridge/buses',
      {
        name: prefix,
        kmsKeyIdentifier: keyArn,
        deadLetterQueueArn: queueArn,
        logging: { level: 'INFO', includesDetail: true, logGroupName },
      },
      201,
    );
  });

  afterAll(async () => {
    await live.send('DELETE', busPath);
    await live.send('DELETE', logGroupPath);
    await live.deleteQueue(queueName);
    await live.send('POST', `/api/kms/keys/${keyArn.split('/')[1]}/deletion`, {
      pendingWindowInDays: 7,
    });
  });

  it(
    'should write the events of an encrypted bus to its log group',
    async () => {
      // Act
      await live.sendJson('POST', '/api/eventbridge/events', {
        entries: [
          { eventBusName: prefix, source: prefix, detailType: 'Test', detail: '{"order":1}' },
        ],
      });

      // Assert
      expect(await getBus()).toMatchObject({
        kmsKeyIdentifier: keyArn,
        deadLetterQueueArn: queueArn,
        logging: { level: 'INFO', includesDetail: true, logGroupName },
      });
      expect(await waitForLogEvent('EVENT_INGEST_SUCCESS')).toBe(true);
    },
    TEST_TIMEOUT_MS,
  );

  it('should save and remove the resource-based policy', async () => {
    // Arrange
    const { arn } = await getBus();
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'allow_account_to_put_events',
          Effect: 'Allow',
          Principal: { AWS: `arn:aws:iam::${arn.split(':')[4]}:root` },
          Action: 'events:PutEvents',
          Resource: arn,
        },
      ],
    });

    // Act and assert
    await live.sendJson('PUT', `${busPath}/policy`, { policy }, 204);
    expect(JSON.parse((await getBus()).policy ?? '')).toEqual(JSON.parse(policy));
    await live.sendJson('DELETE', `${busPath}/policy`, undefined, 204);
    expect((await getBus()).policy).toBeNull();
  });

  it('should change the settings and clear the ones left out', async () => {
    await live.sendJson('PUT', busPath, { description: 'Orders' });

    expect(await getBus()).toMatchObject({
      description: 'Orders',
      kmsKeyIdentifier: null,
      deadLetterQueueArn: null,
      logging: null,
    });
  });
});
