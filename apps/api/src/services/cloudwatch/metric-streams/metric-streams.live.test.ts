import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { MetricStreamDetail } from './metric-streams-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;
const BASE_PATH = '/api/cloudwatch/metric-streams';
const ACCOUNT = '000000000000';

const app = liveApp();
const createdNames: string[] = [];
const createdRoleNames: string[] = [];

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
  await Promise.all(
    createdRoleNames.map((name) => app.request(`/api/iam/roles/${name}`, { method: 'DELETE' })),
  );
});

describeLive('Metric streams against the emulator', () => {
  it('should create, stop, start, update, tag and delete a stream', async () => {
    // Arrange
    const name = uniqueName('lc-cw-ms');
    const settings = {
      firehoseArn: `arn:aws:firehose:us-east-1:${ACCOUNT}:deliverystream/${name}`,
      role: { roleArn: `arn:aws:iam::${ACCOUNT}:role/${name}` },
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
    const listResponse = await app.request(BASE_PATH);
    const { streams } = (await listResponse.json()) as { streams: MetricStreamDetail[] };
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
    expect(streams.find((stream) => stream.name === name)).toMatchObject({
      arn: `arn:aws:cloudwatch:us-east-1:${ACCOUNT}:metric-stream/${name}`,
      firehoseArn: settings.firehoseArn,
      state: 'running',
      outputFormat: 'json',
    });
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

  it('should refuse a new role whose name another role has with a 400', async () => {
    // Arrange: a first stream creates the role
    const roleName = `${uniqueName('lc-cw-ms')}-role`;
    const streamSettings = (name: string) => ({
      name,
      firehoseArn: `arn:aws:firehose:us-east-1:${ACCOUNT}:deliverystream/${name}`,
      role: { newRoleName: roleName },
      outputFormat: 'json',
      filterMode: 'all',
      filters: [],
      additionalStatistics: [],
    });
    const first = uniqueName('lc-cw-ms');
    createdNames.push(first);
    createdRoleNames.push(roleName);
    expect((await sendJson(BASE_PATH, 'POST', streamSettings(first))).status).toBe(HTTP_CREATED);
    const second = uniqueName('lc-cw-ms');
    createdNames.push(second);

    // Act
    const refused = await sendJson(BASE_PATH, 'POST', streamSettings(second));

    // Assert: the form reads the code and shows the message on the role name field
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    const { error } = (await refused.json()) as { error: { code: string; message: string } };
    expect(error).toEqual({
      code: 'RoleNameTakenException',
      message: `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
    });
    expect((await app.request(`${BASE_PATH}/${second}`)).status).toBe(HTTP_NOT_FOUND);
    expect((await app.request(`/api/iam/roles/${roleName}`)).status).toBe(200);
  });

  it('should create a new role that metric streams can assume', async () => {
    // Arrange
    const name = uniqueName('lc-cw-ms');
    const roleName = `${name}-role`;

    // Act
    const created = await sendJson(BASE_PATH, 'POST', {
      name,
      firehoseArn: `arn:aws:firehose:us-east-1:${ACCOUNT}:deliverystream/${name}`,
      role: { newRoleName: roleName },
      outputFormat: 'opentelemetry1.0',
      filterMode: 'all',
      filters: [],
      additionalStatistics: [],
    });
    createdNames.push(name);
    createdRoleNames.push(roleName);
    const roleResponse = await app.request(`/api/iam/roles/${roleName}`);

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect(((await created.json()) as { stream: MetricStreamDetail }).stream.roleArn).toBe(
      `arn:aws:iam::${ACCOUNT}:role/${roleName}`,
    );
    expect(roleResponse.status).toBe(200);
    expect(JSON.stringify(await roleResponse.json())).toContain(
      'streams.metrics.cloudwatch.amazonaws.com',
    );
  });
});
