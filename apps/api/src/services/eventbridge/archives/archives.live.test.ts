import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { RuleDetail } from '../rules/rule-service.js';
import type { ArchiveDetail, ArchiveSummary } from './archive-service.js';
import type { ReplayDetail } from './replay-service.js';

const TEST_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 500;
const POLL_ATTEMPTS = 40;
const MINUTE_MS = 60_000;

describeLive('Archives and replays against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const name = uniqueName('lc-evt-arc');
  const replayName = `${name}-again`;
  const busPath = `/api/eventbridge/buses/${name}`;
  const archivePath = `/api/eventbridge/archives/${name}`;

  const getArchive = async () =>
    (await live.sendJson<{ archive: ArchiveDetail }>('GET', archivePath)).archive;

  async function waitForReplay(state: string, replay = replayName): Promise<ReplayDetail> {
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const response = await live.sendJson<{ replay: ReplayDetail }>(
        'GET',
        `/api/eventbridge/replays/${replay}`,
      );
      if (response.replay.state === state) return response.replay;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw new Error(`Replay ${replay} never reached ${state}.`);
  }

  beforeAll(async () => {
    await live.sendJson('POST', '/api/eventbridge/buses', { name }, 201);
    await live.sendJson(
      'POST',
      '/api/eventbridge/archives',
      {
        name,
        eventBusName: name,
        description: 'Orders',
        eventPattern: JSON.stringify({ source: ['orders'] }),
        retentionDays: 7,
      },
      201,
    );
    const queueArn = await live.createQueue(name);
    await live.sendJson(
      'POST',
      `${busPath}/rules`,
      {
        name,
        state: 'ENABLED',
        eventPattern: JSON.stringify({ source: ['orders'] }),
        targets: [{ arn: queueArn }],
      },
      201,
    );
  });

  afterAll(async () => {
    await live.send('DELETE', archivePath);
    await live.send('DELETE', `${busPath}/rules/${name}`);
    await live.send('DELETE', busPath);
    await live.deleteQueue(name);
  });

  it(
    'should keep the matching events and send them again to the chosen rule',
    async () => {
      // Arrange
      await live.sendJson('POST', '/api/eventbridge/events', {
        entries: ['orders', 'other'].map((source) => ({
          eventBusName: name,
          source,
          detailType: 'Test',
          detail: '{"order":1}',
        })),
      });
      expect(await live.receiveMessages(name)).toHaveLength(1);
      const { archives } = await live.sendJson<{ archives: ArchiveSummary[] }>(
        'GET',
        '/api/eventbridge/archives',
      );
      expect(archives.find((archive) => archive.name === name)).toMatchObject({
        eventBusName: name,
        eventCount: 1,
        retentionDays: 7,
      });
      const { rule } = await live.sendJson<{ rule: RuleDetail }>('GET', `${busPath}/rules/${name}`);

      // Act
      await live.sendJson(
        'POST',
        '/api/eventbridge/replays',
        {
          name: replayName,
          archiveName: name,
          eventsFrom: new Date(Date.now() - MINUTE_MS).toISOString(),
          eventsUntil: new Date(Date.now() + MINUTE_MS).toISOString(),
          ruleArns: [rule.arn],
        },
        201,
      );

      // Assert
      const replay = await waitForReplay('COMPLETED');
      expect(replay).toMatchObject({ archiveName: name, eventBusName: name, ruleArns: [rule.arn] });
      const [message] = await live.receiveMessages(name);
      expect(JSON.parse(message?.body ?? '{}')).toMatchObject({
        source: 'orders',
        'replay-name': replayName,
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should cancel a replay while it runs',
    async () => {
      const canceledReplay = `${name}-cancel`;
      await live.sendJson(
        'POST',
        '/api/eventbridge/replays',
        {
          name: canceledReplay,
          archiveName: name,
          eventsFrom: new Date(Date.now() - MINUTE_MS).toISOString(),
          eventsUntil: new Date().toISOString(),
        },
        201,
      );

      await live.sendJson(
        'POST',
        `/api/eventbridge/replays/${canceledReplay}/cancel`,
        undefined,
        204,
      );

      expect((await waitForReplay('CANCELLED', canceledReplay)).endedAt).not.toBeNull();
    },
    TEST_TIMEOUT_MS,
  );

  it('should change the settings and clear the ones left out', async () => {
    await live.sendJson('PUT', archivePath, { description: 'Changed' });

    expect(await getArchive()).toMatchObject({
      description: 'Changed',
      eventPattern: null,
      retentionDays: null,
    });
  });
});
