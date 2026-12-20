import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  PutMetricDataCommand,
} from '@aws-sdk/client-cloudwatch';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AlarmContributor, AlarmSummary } from './alarms-service.js';

const PREFIX = 'lc-cw-aq';
// Alarms are evaluated on each whole minute, so a state change can take up to two minutes
const STATE_DEADLINE_MS = 130_000;
const POLL_INTERVAL_MS = 5000;
const LIVE_TEST_TIMEOUT_MS = 160_000;
const BREACHING_VALUE = 50;
const QUIET_VALUE = 1;
const SECONDS_BACK = [0, 60, 120];
const MS_PER_SECOND = 1000;

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getCloudWatchClient = clients.provider(
  'cloudwatch-query-alarms-live',
  (baseConfig) => new CloudWatchClient(baseConfig),
);
const createdAlarms: string[] = [];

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

async function readJson<T>(path: string): Promise<T> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

/** One API in breach and one quiet, over the last three minutes. */
async function putRequests(namespace: string): Promise<void> {
  const now = Date.now();
  await getCloudWatchClient().send(
    new PutMetricDataCommand({
      Namespace: namespace,
      MetricData: SECONDS_BACK.flatMap((back) => [
        {
          MetricName: 'Requests',
          Dimensions: [{ Name: 'Api', Value: 'orders' }],
          Value: BREACHING_VALUE,
          Timestamp: new Date(now - back * MS_PER_SECOND),
        },
        {
          MetricName: 'Requests',
          Dimensions: [{ Name: 'Api', Value: 'users' }],
          Value: QUIET_VALUE,
          Timestamp: new Date(now - back * MS_PER_SECOND),
        },
      ]),
    }),
  );
}

async function waitForState(name: string, namespace: string, state: string): Promise<string> {
  const deadline = Date.now() + STATE_DEADLINE_MS;
  let current = '';
  while (Date.now() < deadline) {
    await putRequests(namespace);
    current = (await readJson<{ alarm: AlarmSummary }>(alarmPath(name))).alarm.state;
    if (current === state) return current;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  return current;
}

afterAll(async () => {
  if (createdAlarms.length > 0) {
    await getCloudWatchClient().send(new DeleteAlarmsCommand({ AlarmNames: createdAlarms }));
  }
});

describeLive('CloudWatch alarms on a Metrics Insights query against the emulator', () => {
  it(
    'should create, evaluate and edit a GROUP BY query alarm and list its contributors',
    async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      const namespace = `Playground/${uniqueName(PREFIX)}`;
      const settings = {
        query: `SELECT SUM(Requests) FROM "${namespace}" GROUP BY Api`,
        label: 'Requests by API',
        period: 60,
        evaluationPeriods: 1,
        datapointsToAlarm: 1,
        threshold: 10,
        comparisonOperator: 'GreaterThanThreshold',
        treatMissingData: 'missing',
        alarmActions: [],
        okActions: [],
        insufficientDataActions: [],
      };
      await putRequests(namespace);

      // Act
      const created = await sendJson('/api/cloudwatch/query-alarms', 'POST', {
        name,
        ...settings,
      });
      createdAlarms.push(name);
      const state = await waitForState(name, namespace, 'ALARM');
      const { contributors } = await readJson<{ contributors: AlarmContributor[] }>(
        `${alarmPath(name)}/contributors`,
      );
      const updated = await sendJson(
        `/api/cloudwatch/query-alarms/${encodeURIComponent(name)}`,
        'PUT',
        { ...settings, label: undefined, threshold: 100 },
      );
      const { alarm } = await readJson<{ alarm: AlarmSummary }>(alarmPath(name));

      // Assert
      expect(created.status).toBe(201);
      expect(state).toBe('ALARM');
      expect(contributors.map((contributor) => contributor.attributes)).toEqual([
        { Api: 'orders' },
      ]);
      expect(updated.status).toBe(200);
      expect(alarm).toMatchObject({
        type: 'MetricAlarm',
        metricName: null,
        period: 60,
        threshold: 100,
        insightsQuery: { query: settings.query, label: null },
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it('should refuse a query alarm with an anomaly detection condition', async () => {
    // Act
    const response = await sendJson('/api/cloudwatch/query-alarms', 'POST', {
      name: uniqueName(PREFIX),
      query: 'SELECT AVG(Latency) FROM "Playground/orders"',
      period: 60,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      threshold: 1,
      comparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
      treatMissingData: 'missing',
      alarmActions: [],
      okActions: [],
      insufficientDataActions: [],
    });

    // Assert
    expect(response.status).toBe(400);
  });
});
