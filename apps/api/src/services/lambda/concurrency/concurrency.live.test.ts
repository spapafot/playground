import { afterAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { FunctionConcurrency } from './concurrency-service.js';

const live = createLambdaLiveContext();
const HTTP_TOO_MANY_REQUESTS = 429;

afterAll(live.cleanUp, LIVE_TEST_TIMEOUT_MS);

async function readConcurrency(functionName: string): Promise<FunctionConcurrency> {
  const body = await live.expectOk<{ concurrency: FunctionConcurrency }>(
    `/lambda/functions/${functionName}/concurrency`,
  );
  return body.concurrency;
}

describeLive('Lambda concurrency against the emulator', () => {
  it(
    'should throttle invocations at 0 reserved and run again without a reservation',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}`;

      // Act
      await live.expectOk(`${path}/concurrency`, 'PUT', { reserved: 0 });
      const throttled = await live.send(`${path}/invoke`, 'POST', { payload: '{}' });
      const reserved = await readConcurrency(functionName);
      await live.expectOk(`${path}/concurrency`, 'PUT', { reserved: null });
      const invoked = await live.send(`${path}/invoke`, 'POST', { payload: '{}' });

      // Assert
      expect(throttled.status).toBe(HTTP_TOO_MANY_REQUESTS);
      expect(throttled.body).toMatchObject({ error: { code: 'TooManyRequestsException' } });
      expect(reserved).toMatchObject({ reserved: 0, recursiveLoop: 'Terminate' });
      expect(invoked.status).toBe(200);
      expect((await readConcurrency(functionName)).reserved).toBeNull();
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should provision concurrency for a version and save recursive loop detection',
    async () => {
      // Arrange
      const functionName = await live.createFunction();
      const path = `/lambda/functions/${functionName}`;
      await live.expectOk(`${path}/versions`, 'POST', {});

      // Act
      await live.expectOk(`${path}/recursive-loop`, 'PUT', { recursiveLoop: 'Allow' });
      await live.expectOk(`${path}/provisioned-concurrency/1`, 'PUT', { concurrentExecutions: 2 });
      const ready = await live.waitFor('provisioned concurrency', async () => {
        const concurrency = await readConcurrency(functionName);
        return concurrency.provisioned[0]?.status === 'READY' && concurrency;
      });
      await live.expectOk(`${path}/provisioned-concurrency/1`, 'DELETE');

      // Assert
      expect(ready.recursiveLoop).toBe('Allow');
      expect(ready.provisioned).toMatchObject([{ qualifier: '1', requested: 2, allocated: 2 }]);
      expect((await readConcurrency(functionName)).provisioned).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
