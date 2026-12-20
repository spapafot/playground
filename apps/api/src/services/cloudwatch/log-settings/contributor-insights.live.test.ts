import {
  CloudWatchLogsClient,
  CreateLogStreamCommand,
  PutLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const HTTP_CREATED = 201;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const REPORT_WINDOW_MS = 3_600_000;
const REPORT_PERIOD_SECONDS = 60;
const MINUTE_MS = 60_000;

const app = liveApp();
const config = loadConfig();
const getLogsClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-contributor-insights-live',
  (baseConfig) => new CloudWatchLogsClient(baseConfig),
);
const createdGroups: string[] = [];
const createdRules: string[] = [];

type Json = Record<string, unknown>;

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Json };
}

function rulePath(name: string): string {
  return `/contributor-insights-rules/${encodeURIComponent(name)}`;
}

async function createGroup(): Promise<string> {
  const name = `/lc-cw-lx/${uniqueName('rules')}`;
  expect((await call('/log-groups', 'POST', { name })).status).toBe(HTTP_CREATED);
  createdGroups.push(name);
  return name;
}

/** JSON events one minute apart, so the report has a data point per minute. */
async function writeJsonEvents(group: string, users: string[]): Promise<void> {
  const logStreamName = uniqueName('stream');
  await getLogsClient().send(new CreateLogStreamCommand({ logGroupName: group, logStreamName }));
  const now = Date.now();
  await getLogsClient().send(
    new PutLogEventsCommand({
      logGroupName: group,
      logStreamName,
      logEvents: users.map((user, index) => ({
        timestamp: now - (users.length - index) * MINUTE_MS,
        message: JSON.stringify({ user, level: 'ERROR' }),
      })),
    }),
  );
}

afterAll(async () => {
  for (const name of createdRules) await call(rulePath(name), 'DELETE');
  for (const name of createdGroups) await call(`/log-groups/${encodeURIComponent(name)}`, 'DELETE');
});

describeLive('Contributor Insights rule edits against the emulator', () => {
  it('should edit a rule onto a second log group and report its contributors over time', async () => {
    // Arrange
    const first = await createGroup();
    const second = await createGroup();
    const name = uniqueName('lc-cw-lx-rule');
    const settings = {
      logFormat: 'JSON',
      aggregateOn: 'Count',
      filters: [],
      enabled: true,
    };
    const created = await call('/contributor-insights-rules', 'POST', {
      name,
      logGroupNames: [first],
      keys: ['$.user'],
      ...settings,
    });
    createdRules.push(name);

    // Act
    const edited = await call(rulePath(name), 'PUT', {
      logGroupNames: [first, second],
      keys: ['$.user', '$.level'],
      ...settings,
    });
    const missing = await call(rulePath(`${name}-missing`), 'PUT', {
      logGroupNames: [first],
      keys: ['$.user'],
      ...settings,
    });
    await writeJsonEvents(second, ['ana', 'bob', 'ana']);
    const endTime = Date.now() + MINUTE_MS;
    const report = await call(
      `${rulePath(name)}/report?startTime=${endTime - REPORT_WINDOW_MS}&endTime=${endTime}&period=${REPORT_PERIOD_SECONDS}`,
    );
    const secondGroupRules = await call(
      `/log-groups/${encodeURIComponent(second)}/contributor-insights-rules`,
    );

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect(edited.status).toBe(HTTP_OK);
    expect(edited.body.rule).toMatchObject({
      name,
      logGroupNames: [first, second],
      keys: ['$.user', '$.level'],
    });
    expect(missing.status).toBe(HTTP_NOT_FOUND);
    expect(secondGroupRules.body.rules).toEqual([expect.objectContaining({ name })]);
    const contributors = (report.body.report as Json).contributors as Array<{
      keys: string[];
      value: number;
      points: Array<{ timestamp: string; value: number }>;
    }>;
    expect(contributors[0]).toMatchObject({ keys: ['ana', 'ERROR'], value: 2 });
    expect(contributors[0]?.points).toHaveLength(2);
  });
});
