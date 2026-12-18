import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { MetricStreamDetail } from './metric-streams-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const BASE_PATH = '/api/cloudwatch/metric-streams';
const ACCOUNT = '000000000000';

const app = liveApp();
const createdNames: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readStream(name: string): Promise<MetricStreamDetail> {
  const response = await app.request(`${BASE_PATH}/${name}`);
  return ((await response.json()) as { stream: MetricStreamDetail }).stream;
}

afterAll(async () => {
  await Promise.all(
    createdNames.map((name) => app.request(`${BASE_PATH}/${name}`, { method: 'DELETE' })),
  );
});

describeLive('Metric streams against the emulator', () => {
  it('should create, stop, start, update, tag and delete a stream', async () => {
    // Arrange
    const name = uniqueName('lc-cw-ms');
    const settings = {
      firehoseArn: `arn:aws:firehose:us-east-1:${ACCOUNT}:deliverystream/${name}`,
      roleArn: `arn:aws:iam::${ACCOUNT}:role/${name}`,
      outputFormat: 'json',
      filterMode: 'include',
      filters: [{ namespace: 'AWS/Lambda', metricNames: ['Errors'] }],
      additionalStatistics: [
        { namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['p99'] },
      ],
    };

    // Act
    const created = await sendJson(BASE_PATH, 'POST', { ...settings, name, tags: { team: 'a' } });
    createdNames.push(name);
    const duplicate = await sendJson(BASE_PATH, 'POST', { ...settings, name });
    const stopped = await sendJson(`${BASE_PATH}/${name}/state`, 'PUT', { running: false });
    const afterStop = await readStream(name);
    await sendJson(`${BASE_PATH}/${name}/state`, 'PUT', { running: true });
    const updated = await sendJson(`${BASE_PATH}/${name}`, 'PUT', {
      ...settings,
      outputFormat: 'opentelemetry1.0',
      filterMode: 'exclude',
      filters: [{ namespace: 'AWS/SQS', metricNames: [] }],
      additionalStatistics: [],
    });
    const tagged = await sendJson(`${BASE_PATH}/${name}/tags`, 'PUT', { tags: { env: 'dev' } });
    const afterUpdate = await readStream(name);
    const deleted = await app.request(`${BASE_PATH}/${name}`, { method: 'DELETE' });
    const readAfterDelete = await app.request(`${BASE_PATH}/${name}`);

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    expect(stopped.status).toBe(HTTP_NO_CONTENT);
    expect(afterStop.state).toBe('stopped');
    expect(updated.status).toBe(200);
    expect(tagged.status).toBe(HTTP_NO_CONTENT);
    expect(afterUpdate).toMatchObject({
      state: 'running',
      outputFormat: 'opentelemetry1.0',
      filterMode: 'exclude',
      filters: [{ namespace: 'AWS/SQS', metricNames: [] }],
      tags: { env: 'dev' },
    });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(readAfterDelete.status).toBe(HTTP_NOT_FOUND);
  });
});
