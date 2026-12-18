import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { TailedLogEvent } from './live-tail.js';

const CLOCK_SKEW_MS = 1000;

describeLive('Lambda Live Tail against the live emulator', () => {
  const live = createLambdaLiveContext();

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  it(
    'should return the log lines of an invocation that came after the session started',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const startTime = Date.now() - CLOCK_SKEW_MS;
      const eventsPath = (filterPattern = '') =>
        `/lambda/functions/${functionName}/log-events?startTime=${startTime}&filterPattern=${encodeURIComponent(filterPattern)}`;

      // Act
      await live.expectOk(`/lambda/functions/${functionName}/invoke`, 'POST', { payload: '{}' });
      const events = await live.waitFor('the REPORT line', async () => {
        const body = await live.expectOk<{ events: TailedLogEvent[] }>(eventsPath());
        return body.events.some((event) => event.message.startsWith('REPORT'))
          ? body.events
          : undefined;
      });
      const filtered = await live.expectOk<{ events: TailedLogEvent[] }>(eventsPath('REPORT'));

      // Assert
      expect(events.map((event) => event.message.split(' ')[0])).toEqual(
        expect.arrayContaining(['START', 'END', 'REPORT']),
      );
      expect(filtered.events.every((event) => event.message.startsWith('REPORT'))).toBe(true);
      expect(filtered.events.length).toBeGreaterThan(0);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
