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
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AlarmHistoryEntry, AlarmSummary } from './alarms-service.js';

const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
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

const getIamClient = clients.provider(
  'cloudwatch-log-alarms-live-iam',
  (baseConfig) => new IAMClient(baseConfig),
);

const logGroupName = `/${uniqueName(PREFIX)}`;
const createdLogAlarms: string[] = [];
const createdRoles: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function logAlarmSettings(roleName: string) {
  return {
    description: 'Errors in the orders API',
    queryString: QUERY,
    logGroupNames: [logGroupName],
    role: { newRoleName: roleName },
    scheduleExpression: 'rate(1 minute)',
    startTimeOffset: 300,
    endTimeOffset: 0,
    aggregationExpression: 'count(*)',
    queryResultsToEvaluate: 1,
    queryResultsToAlarm: 1,
    threshold: 1,
    comparisonOperator: 'GreaterThanOrEqualToThreshold',
    treatMissingData: 'missing',
    alarmActions: [],
    okActions: [],
    insufficientDataActions: [],
  };
}

async function roleExists(roleName: string): Promise<boolean> {
  try {
    await getIamClient().send(new GetRoleCommand({ RoleName: roleName }));
    return true;
  } catch {
    return false;
  }
}

async function deleteRole(roleName: string): Promise<void> {
  const { PolicyNames = [] } = await getIamClient()
    .send(new ListRolePoliciesCommand({ RoleName: roleName }))
    .catch(() => ({ PolicyNames: [] }));
  for (const policyName of PolicyNames) {
    await getIamClient().send(
      new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }),
    );
  }
  await getIamClient()
    .send(new DeleteRoleCommand({ RoleName: roleName }))
    .catch(() => undefined);
}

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
  for (const roleName of createdRoles) {
    await deleteRole(roleName);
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

  it('should create a log alarm with a new role, edit it and keep its tags', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    const roleName = uniqueName(PREFIX);
    createdLogAlarms.push(name);
    createdRoles.push(roleName);

    // Act
    const created = await sendJson('/api/cloudwatch/log-alarms', 'POST', {
      name,
      ...logAlarmSettings(roleName),
      tags: { team: 'orders' },
    });
    const { alarm: createdAlarm } = (await created.json()) as { alarm: AlarmSummary };
    const edited = await sendJson(`/api/cloudwatch/log-alarms/${encodeURIComponent(name)}`, 'PUT', {
      ...logAlarmSettings(roleName),
      description: undefined,
      role: { roleArn: createdAlarm.logQuery?.roleArn },
      aggregationExpression: 'sum(bytes)',
      queryResultsToEvaluate: 3,
      queryResultsToAlarm: 2,
    });
    const { tags } = await readJson<{ tags: Record<string, string> }>(`${alarmPath(name)}/tags`);

    // Assert
    expect(created.status).toBe(201);
    expect(createdAlarm.logQuery?.roleArn).toMatch(new RegExp(`:role/${roleName}$`));
    expect(await roleExists(roleName)).toBe(true);
    expect(edited.status).toBe(200);
    const { alarm } = (await edited.json()) as { alarm: AlarmSummary };
    expect(alarm).toMatchObject({
      description: null,
      evaluationPeriods: 3,
      datapointsToAlarm: 2,
      logQuery: { aggregationExpression: 'sum(bytes)' },
    });
    expect(tags).toEqual({ team: 'orders' });
  });

  it('should refuse a taken role name with a 400 that names the role and keep that role', async () => {
    // Arrange: a role of the same name that the alarm did not make
    const name = uniqueName(PREFIX);
    const roleName = uniqueName(PREFIX);
    createdLogAlarms.push(name);
    createdRoles.push(roleName);
    await getIamClient().send(
      new CreateRoleCommand({
        RoleName: roleName,
        AssumeRolePolicyDocument: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { Service: 'logs.amazonaws.com' },
              Action: 'sts:AssumeRole',
            },
          ],
        }),
      }),
    );

    // Act
    const refused = await sendJson('/api/cloudwatch/log-alarms', 'POST', {
      name,
      ...logAlarmSettings(roleName),
    });

    // Assert: not a 409, which the wizard reads as a taken alarm name
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    const { error } = (await refused.json()) as { error: { message: string } };
    expect(error.message).toBe(
      `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
    );
    expect(await roleExists(roleName)).toBe(true);
    expect((await app.request(alarmPath(name))).status).toBe(404);
  });

  it('should leave no role behind when the alarm is refused', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    const roleName = uniqueName(PREFIX);
    createdLogAlarms.push(name);
    createdRoles.push(roleName);

    // Act
    const refused = await sendJson('/api/cloudwatch/log-alarms', 'POST', {
      name,
      ...logAlarmSettings(roleName),
      // The emulator refuses an action in another Region
      alarmActions: ['arn:aws:sns:eu-west-1:000000000000:alerts'],
    });

    // Assert
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(await roleExists(roleName)).toBe(false);
    expect((await app.request(alarmPath(name))).status).toBe(404);
  });
});
