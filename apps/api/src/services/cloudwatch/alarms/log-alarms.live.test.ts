import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  PutLogAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  DeleteLogGroupCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AlarmHistoryEntry, AlarmSummary } from './alarms-service.js';

const HTTP_NO_CONTENT = 204;
const PREFIX = 'lc-cw-ax';
const QUERY = 'fields @timestamp, @message | filter @message like /ERROR/';

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getCloudWatchClient = clients.provider(
  'cloudwatch-log-alarms-live',
  (baseConfig) => new CloudWatchClient(baseConfig),
);
const getLogsClient = clients.provider(
  'cloudwatch-log-alarms-live-logs',
  (baseConfig) => new CloudWatchLogsClient(baseConfig),
);

const logGroupName = `/${uniqueName(PREFIX)}`;
const createdLogAlarms: string[] = [];

function alarmPath(name: string): string {
  return `/api/cloudwatch/alarms/${encodeURIComponent(name)}`;
}

async function readJson<T>(path: string): Promise<T> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

beforeAll(async () => {
  await getLogsClient().send(new CreateLogGroupCommand({ logGroupName }));
});

afterAll(async () => {
  // DeleteAlarms refuses log alarms together with other kinds, and a deleted one is gone already
  for (const name of createdLogAlarms) {
    await getCloudWatchClient()
      .send(new DeleteAlarmsCommand({ AlarmNames: [name] }))
      .catch(() => undefined);
  }
  await getLogsClient().send(new DeleteLogGroupCommand({ logGroupName }));
});

describeLive('CloudWatch log alarms against the emulator', () => {
  it('should list, show and delete a log alarm with its history', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    createdLogAlarms.push(name);
    await getCloudWatchClient().send(
      new PutLogAlarmCommand({
        AlarmName: name,
        ScheduledQueryConfiguration: {
          QueryString: QUERY,
          LogGroupIdentifiers: [logGroupName],
          ScheduledQueryRoleARN: `arn:aws:iam::000000000000:role/${name}`,
          ScheduleConfiguration: { ScheduleExpression: 'rate(5 minutes)', StartTimeOffset: 300 },
          AggregationExpression: 'count(*)',
        },
        QueryResultsToEvaluate: 2,
        QueryResultsToAlarm: 1,
        Threshold: 1,
        ComparisonOperator: 'GreaterThanThreshold',
      }),
    );

    // Act
    const { alarms } = await readJson<{ alarms: AlarmSummary[] }>('/api/cloudwatch/alarms');
    const { alarm } = await readJson<{ alarm: AlarmSummary }>(alarmPath(name));
    const { items } = await readJson<{ items: AlarmHistoryEntry[] }>(`${alarmPath(name)}/history`);
    const deleted = await app.request(alarmPath(name), { method: 'DELETE' });

    // Assert
    expect(alarms.find((listed) => listed.name === name)?.type).toBe('LogAlarm');
    expect(alarm).toMatchObject({
      type: 'LogAlarm',
      evaluationPeriods: 2,
      datapointsToAlarm: 1,
      threshold: 1,
      logQuery: {
        queryString: QUERY,
        logGroupNames: [logGroupName],
        scheduleExpression: 'rate(5 minutes)',
        startTimeOffset: 300,
        aggregationExpression: 'count(*)',
      },
    });
    expect(items.map((item) => item.type)).toContain('ConfigurationUpdate');
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect((await app.request(alarmPath(name))).status).toBe(404);
  });
});
