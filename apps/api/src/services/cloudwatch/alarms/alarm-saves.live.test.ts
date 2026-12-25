import {
  CloudWatchClient,
  type CompositeAlarm,
  DeleteAlarmMuteRuleCommand,
  DeleteAlarmsCommand,
  DescribeAlarmsCommand,
  GetAlarmMuteRuleCommand,
  type LogAlarm,
  type MetricAlarm,
  PutAlarmMuteRuleCommand,
  PutCompositeAlarmCommand,
  PutLogAlarmCommand,
  PutMetricAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  DeleteLogGroupCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { CreateRoleCommand, DeleteRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const PREFIX = 'lc-eve-al';
const NAMESPACE = 'lc-eve';
const ACCOUNT = '000000000000';
const ROLE_NAME = uniqueName(`${PREFIX}-role`);
const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/${ROLE_NAME}`;
const LOG_GROUP = uniqueName(`${PREFIX}-logs`);
const TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'logs.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});
/** Fields that a save, or the evaluation of the alarm, moves on its own. */
const MOVING_FIELDS = [
  'AlarmConfigurationUpdatedTimestamp',
  'StateReason',
  'StateReasonData',
  'StateTransitionedTimestamp',
  'StateUpdatedTimestamp',
  'StateValue',
  'EvaluationState',
];
const NO_ACTIONS = { alarmActions: [], okActions: [], insufficientDataActions: [] };

const app = liveApp();
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getCloudWatch = clients.provider('alarm-saves-live', (base) => new CloudWatchClient(base));
const getLogs = clients.provider('alarm-saves-live-logs', (base) => new CloudWatchLogsClient(base));
const getIam = clients.provider('alarm-saves-live-iam', (base) => new IAMClient(base));
/** Deleted one by one, as an alarm can use the one before it. */
const createdAlarms: string[] = [];

type StoredAlarm = MetricAlarm | CompositeAlarm | LogAlarm;

async function readAlarm(name: string): Promise<Record<string, unknown>> {
  const response = await getCloudWatch().send(
    new DescribeAlarmsCommand({
      AlarmNames: [name],
      AlarmTypes: ['MetricAlarm', 'CompositeAlarm', 'LogAlarm'],
    }),
  );
  const alarm: StoredAlarm | undefined =
    response.MetricAlarms?.[0] ?? response.CompositeAlarms?.[0] ?? response.LogAlarms?.[0];
  return Object.fromEntries(
    Object.entries(alarm ?? {}).filter(([field]) => !MOVING_FIELDS.includes(field)),
  );
}

async function save(path: string, body: unknown): Promise<number> {
  const response = await app.request(`/api/cloudwatch/${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.status;
}

describeLive('Alarm saves keep what the form does not show, against the emulator', () => {
  beforeAll(async () => {
    await getIam().send(
      new CreateRoleCommand({ RoleName: ROLE_NAME, AssumeRolePolicyDocument: TRUST_POLICY }),
    );
    await getLogs().send(new CreateLogGroupCommand({ logGroupName: LOG_GROUP }));
  });

  afterAll(async () => {
    for (const name of createdAlarms.reverse()) {
      await getCloudWatch().send(new DeleteAlarmsCommand({ AlarmNames: [name] }));
    }
    await getLogs().send(new DeleteLogGroupCommand({ logGroupName: LOG_GROUP }));
    await getIam().send(new DeleteRoleCommand({ RoleName: ROLE_NAME }));
  });

  it('should change only the threshold of an alarm on a metric', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    await getCloudWatch().send(
      new PutMetricAlarmCommand({
        AlarmName: name,
        Namespace: NAMESPACE,
        MetricName: 'Load',
        ExtendedStatistic: 'p90',
        Unit: 'Milliseconds',
        Period: 60,
        EvaluationPeriods: 2,
        Threshold: 10,
        ComparisonOperator: 'GreaterThanThreshold',
        EvaluateLowSampleCountPercentile: 'ignore',
        AlarmDescription: 'set elsewhere',
      }),
    );
    createdAlarms.push(name);
    const before = await readAlarm(name);
    const loaded = {
      description: 'opened',
      namespace: NAMESPACE,
      metricName: 'Load',
      dimensions: [],
      statistic: 'p90',
      period: 60,
      evaluationPeriods: 2,
      datapointsToAlarm: 2,
      threshold: 10,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      ...NO_ACTIONS,
    };

    // Act
    const status = await save(`alarms/${name}`, { ...loaded, threshold: 20, loaded });

    // Assert
    expect(status).toBe(200);
    expect(await readAlarm(name)).toEqual({
      ...before,
      Threshold: 20,
      DatapointsToAlarm: 2,
      TreatMissingData: 'missing',
    });
  });

  it('should change only the threshold of an alarm on a query', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    const query = `SELECT AVG(Load) FROM "${NAMESPACE}"`;
    await getCloudWatch().send(
      new PutMetricAlarmCommand({
        AlarmName: name,
        Metrics: [{ Id: 'custom', Expression: query, Period: 60, Label: 'Load', ReturnData: true }],
        EvaluationPeriods: 1,
        DatapointsToAlarm: 1,
        Threshold: 10,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'missing',
      }),
    );
    createdAlarms.push(name);
    const before = await readAlarm(name);
    const loaded = {
      query,
      label: 'Load',
      period: 60,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      threshold: 10,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      ...NO_ACTIONS,
    };

    // Act
    const status = await save(`query-alarms/${name}`, { ...loaded, threshold: 20, loaded });

    // Assert
    expect(status).toBe(200);
    expect(await readAlarm(name)).toEqual({ ...before, Threshold: 20 });
  });

  it('should save an alarm with a statistic that Playground does not offer', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    await getCloudWatch().send(
      new PutMetricAlarmCommand({
        AlarmName: name,
        Namespace: NAMESPACE,
        MetricName: 'Load',
        ExtendedStatistic: 'tm99',
        Period: 60,
        EvaluationPeriods: 1,
        DatapointsToAlarm: 1,
        Threshold: 10,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'missing',
      }),
    );
    createdAlarms.push(name);
    const before = await readAlarm(name);
    const loaded = {
      namespace: NAMESPACE,
      metricName: 'Load',
      dimensions: [],
      statistic: 'tm99',
      period: 60,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      threshold: 10,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      ...NO_ACTIONS,
    };

    // Act
    const saved = await save(`alarms/${name}`, { ...loaded, threshold: 20, loaded });
    const refused = await save(`alarms/${name}`, { ...loaded, statistic: 'tm98', loaded });

    // Assert
    expect([saved, refused]).toEqual([200, 400]);
    expect(await readAlarm(name)).toEqual({ ...before, Threshold: 20 });
  });

  it('should keep the rule that a composite alarm was given meanwhile', async () => {
    // Arrange
    const child = uniqueName(PREFIX);
    const name = uniqueName(PREFIX);
    await getCloudWatch().send(
      new PutMetricAlarmCommand({
        AlarmName: child,
        Namespace: NAMESPACE,
        MetricName: 'Load',
        Statistic: 'Average',
        Period: 60,
        EvaluationPeriods: 1,
        Threshold: 10,
        ComparisonOperator: 'GreaterThanThreshold',
      }),
    );
    createdAlarms.push(child);
    await getCloudWatch().send(
      new PutCompositeAlarmCommand({
        AlarmName: name,
        AlarmRule: `NOT ALARM("${child}")`,
        ActionsEnabled: false,
      }),
    );
    createdAlarms.push(name);
    const before = await readAlarm(name);
    const loaded = { alarmRule: `ALARM("${child}")`, ...NO_ACTIONS };

    // Act
    const kept = await save(`composite-alarms/${name}`, { ...loaded, description: 'new', loaded });
    const after = await readAlarm(name);
    const refused = await save(`composite-alarms/${name}`, {
      ...loaded,
      alarmRule: `OK("${child}")`,
      loaded,
    });

    // Assert
    expect(kept).toBe(200);
    expect(after).toEqual({ ...before, AlarmDescription: 'new' });
    expect(refused).toBe(409);
  });

  it('should save the threshold with the metric that it was made for', async () => {
    // Arrange: somebody else picks another metric while the form is open
    const name = uniqueName(PREFIX);
    const condition = {
      AlarmName: name,
      Namespace: NAMESPACE,
      Statistic: 'Average' as const,
      Period: 60,
      EvaluationPeriods: 1,
      DatapointsToAlarm: 1,
      Threshold: 10,
      ComparisonOperator: 'GreaterThanThreshold' as const,
      TreatMissingData: 'missing',
    };
    await getCloudWatch().send(new PutMetricAlarmCommand({ ...condition, MetricName: 'Requests' }));
    createdAlarms.push(name);
    const loaded = {
      namespace: NAMESPACE,
      metricName: 'Load',
      dimensions: [],
      statistic: 'Average',
      period: 60,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      threshold: 10,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      ...NO_ACTIONS,
    };
    const edited = { ...loaded, threshold: 20 };

    // Act
    const refused = await save(`alarms/${name}`, { ...edited, loaded });
    const afterRefusal = await readAlarm(name);
    const reopened = { ...loaded, metricName: 'Requests' };
    const saved = await save(`alarms/${name}`, { ...edited, loaded: reopened });

    // Assert
    expect([refused, saved]).toEqual([409, 200]);
    expect(afterRefusal).toMatchObject({ MetricName: 'Requests', Threshold: 10 });
    expect(await readAlarm(name)).toMatchObject({ MetricName: 'Load', Threshold: 20 });
  });

  it('should save another suppressor only when nobody else changed the suppression', async () => {
    // Arrange: somebody else removes the suppressor while the form is open
    const [child, first, second] = [0, 1, 2].map(() => uniqueName(PREFIX)) as [
      string,
      string,
      string,
    ];
    for (const AlarmName of [child, first, second]) {
      await getCloudWatch().send(
        new PutMetricAlarmCommand({
          AlarmName,
          Namespace: NAMESPACE,
          MetricName: 'Load',
          Statistic: 'Average',
          Period: 60,
          EvaluationPeriods: 1,
          Threshold: 10,
          ComparisonOperator: 'GreaterThanThreshold',
        }),
      );
      createdAlarms.push(AlarmName);
    }
    const name = uniqueName(PREFIX);
    const alarmRule = `ALARM("${child}")`;
    await getCloudWatch().send(
      new PutCompositeAlarmCommand({ AlarmName: name, AlarmRule: alarmRule }),
    );
    createdAlarms.push(name);
    const reopened = { alarmRule, ...NO_ACTIONS };
    const loaded = {
      ...reopened,
      actionsSuppressor: first,
      actionsSuppressorWaitPeriod: 60,
      actionsSuppressorExtensionPeriod: 60,
    };
    const edited = { ...loaded, actionsSuppressor: second };

    // Act
    const refused = await save(`composite-alarms/${name}`, { ...edited, loaded });
    const afterRefusal = await readAlarm(name);
    const saved = await save(`composite-alarms/${name}`, { ...edited, loaded: reopened });

    // Assert
    expect([refused, saved]).toEqual([409, 200]);
    expect(afterRefusal['ActionsSuppressor'] ?? '').toBe('');
    expect(await readAlarm(name)).toMatchObject({
      ActionsSuppressor: second,
      ActionsSuppressorWaitPeriod: 60,
      ActionsSuppressorExtensionPeriod: 60,
    });
  });

  it('should save the schedule of a mute rule with its time zone', async () => {
    // Arrange: somebody else moves the hour while the form is open
    const name = uniqueName(PREFIX);
    await getCloudWatch().send(
      new PutAlarmMuteRuleCommand({
        Name: name,
        Rule: {
          Schedule: { Expression: 'cron(0 5 * * *)', Duration: 'PT2H', Timezone: 'UTC' },
        },
      }),
    );
    const readSchedule = async () =>
      (await getCloudWatch().send(new GetAlarmMuteRuleCommand({ AlarmMuteRuleName: name }))).Rule
        ?.Schedule;
    try {
      const loaded = {
        expression: 'cron(0 2 * * *)',
        duration: 'PT2H',
        timezone: 'UTC',
        alarmNames: [],
      };
      const edited = { ...loaded, timezone: 'Europe/Athens' };

      // Act
      const refused = await save(`alarm-mute-rules/${name}`, { ...edited, loaded });
      const afterRefusal = await readSchedule();
      const reopened = { ...loaded, expression: 'cron(0 5 * * *)' };
      const saved = await save(`alarm-mute-rules/${name}`, { ...edited, loaded: reopened });

      // Assert
      expect([refused, saved]).toEqual([409, 200]);
      expect(afterRefusal).toMatchObject({ Expression: 'cron(0 5 * * *)', Timezone: 'UTC' });
      expect(await readSchedule()).toMatchObject({
        Expression: 'cron(0 2 * * *)',
        Timezone: 'Europe/Athens',
      });
    } finally {
      await getCloudWatch().send(new DeleteAlarmMuteRuleCommand({ AlarmMuteRuleName: name }));
    }
  });

  it('should change only the threshold of a log alarm', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    await getCloudWatch().send(
      new PutLogAlarmCommand({
        AlarmName: name,
        ScheduledQueryConfiguration: {
          QueryString: 'fields @message',
          LogGroupIdentifiers: [LOG_GROUP],
          ScheduledQueryRoleARN: ROLE_ARN,
          AggregationExpression: 'count(*)',
          ScheduleConfiguration: {
            ScheduleExpression: 'rate(5 minutes)',
            StartTimeOffset: 300,
            EndTimeOffset: 0,
          },
          Tags: [{ Key: 'team', Value: 'orders' }],
        },
        QueryResultsToEvaluate: 1,
        QueryResultsToAlarm: 1,
        Threshold: 5,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'missing',
        ActionLogLineCount: 5,
        ActionLogLineRoleArn: ROLE_ARN,
      }),
    );
    createdAlarms.push(name);
    const before = await readAlarm(name);
    const { alarm } = (await (await app.request(`/api/cloudwatch/alarms/${name}`)).json()) as {
      alarm: { logQuery: Record<string, unknown> };
    };
    const loaded = {
      queryString: alarm.logQuery['queryString'],
      logGroupNames: alarm.logQuery['logGroupNames'],
      role: { roleArn: ROLE_ARN },
      scheduleExpression: 'rate(5 minutes)',
      startTimeOffset: 300,
      endTimeOffset: 0,
      aggregationExpression: 'count(*)',
      queryResultsToEvaluate: 1,
      queryResultsToAlarm: 1,
      threshold: 5,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      ...NO_ACTIONS,
    };

    // Act
    const status = await save(`log-alarms/${name}`, { ...loaded, threshold: 7, loaded });

    // Assert
    expect(status).toBe(200);
    expect(await readAlarm(name)).toEqual({ ...before, Threshold: 7 });
  });
});
