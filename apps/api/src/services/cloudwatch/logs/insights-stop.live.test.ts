import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HOUR_MS = 3_600_000;

const app = liveApp();
const createdGroups: string[] = [];

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : null) as Record<string, unknown>,
  };
}

afterAll(async () => {
  for (const name of createdGroups) await call(`/log-groups/${encodeURIComponent(name)}`, 'DELETE');
});

describeLive('Stopping a Logs Insights query against the emulator', () => {
  it('should stop a query that has not finished, which then reports Cancelled', async () => {
    // Arrange
    const group = `/lc-cw-lx/${uniqueName('stop')}`;
    expect((await call('/log-groups', 'POST', { name: group })).status).toBe(HTTP_CREATED);
    createdGroups.push(group);
    const endTime = Date.now();
    const started = await call('/logs/queries', 'POST', {
      queryString: 'fields @message',
      logGroupNames: [group],
      startTime: endTime - HOUR_MS,
      endTime,
    });
    const queryId = started.body.queryId as string;

    // Act
    const stopped = await call(`/logs/queries/${queryId}/stop`, 'POST');
    const result = await call(`/logs/queries/${queryId}`);

    // Assert
    expect(started.status).toBe(HTTP_CREATED);
    expect(stopped.status).toBe(HTTP_NO_CONTENT);
    expect(result.body.query).toMatchObject({ id: queryId, status: 'Cancelled' });
  });
});
