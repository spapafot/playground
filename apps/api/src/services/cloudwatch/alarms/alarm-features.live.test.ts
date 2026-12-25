import {
  CloudWatchClient,
  DeleteAlarmMuteRuleCommand,
  DeleteAlarmsCommand,
  DeleteAnomalyDetectorCommand,
  DescribeAlarmsCommand,
  PutAlarmMuteRuleCommand,
  PutMetricAlarmCommand,
  type PutMetricAlarmCommandInput,
  SetAlarmStateCommand,
} from '@aws-sdk/client-cloudwatch';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { LAMBDA_LIVE_TEST_TIMEOUT_MS, createLiveLambdaHelpers } from '../../../test/live-lambda.js';
import { alarmStatementId } from './alarm-action-access.js';
import type { AlarmSummary } from './alarms-service.js';
import type { MuteRuleDetail, MuteRuleSummary } from './mute-rules/mute-rules-service.js';

const HTTP_NO_CONTENT = 204;
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_REQUEST = 400;
const PREFIX = 'lc-cw-al';

const app = liveApp();
const lambda = createLiveLambdaHelpers(app);
const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getCloudWatchClient = clients.provider(
  'cloudwatch-alarm-features-live',
  (baseConfig) => new CloudWatchClient(baseConfig),
);

const createdMetricAlarms: string[] = [];
const createdCompositeAlarms: string[] = [];
const createdMuteRules: string[] = [];
const createdFunctions: string[] = [];
/** Metric names of anomaly detection alarms: the emulator trains a detector for each. */
const anomalyMetricNames: string[] = [];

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

function metricAlarmSettings(actions: string[] = []) {
  return {
    namespace: `Playground/${PREFIX}`,
    metricName: 'Load',
    dimensions: [],
    statistic: 'Average',
    period: 60,
    evaluationPeriods: 1,
    datapointsToAlarm: 1,
    threshold: 10,
    comparisonOperator: 'GreaterThanThreshold',
    treatMissingData: 'missing',
    alarmActions: actions,
    okActions: [],
    insufficientDataActions: [],
  };
}

async function createMetricAlarm(extra: Record<string, unknown> = {}): Promise<string> {
  const name = uniqueName(PREFIX);
  const response = await sendJson('/api/cloudwatch/alarms', 'POST', {
    name,
    ...metricAlarmSettings(),
    ...extra,
  });
  expect(response.status).toBe(201);
  createdMetricAlarms.push(name);
  return name;
}

async function readJson<T>(path: string): Promise<T> {
  const response = await app.request(path);
  expect(response.status).toBe(200);
  return (await response.json()) as T;
}

afterAll(async () => {
  // A composite alarm keeps its children from being deleted, and goes one per request
  for (const name of createdCompositeAlarms) {
    await getCloudWatchClient().send(new DeleteAlarmsCommand({ AlarmNames: [name] }));
  }
  if (createdMetricAlarms.length > 0) {
    await getCloudWatchClient().send(new DeleteAlarmsCommand({ AlarmNames: createdMetricAlarms }));
  }
  for (const metricName of anomalyMetricNames) {
    await getCloudWatchClient()
      .send(
        new DeleteAnomalyDetectorCommand({
          SingleMetricAnomalyDetector: {
            Namespace: `Playground/${PREFIX}`,
            MetricName: metricName,
            Dimensions: [],
            Stat: 'Average',
          },
        }),
      )
      .catch(() => undefined);
  }
  for (const name of createdMuteRules) {
    await getCloudWatchClient()
      .send(new DeleteAlarmMuteRuleCommand({ AlarmMuteRuleName: name }))
      .catch(() => undefined);
  }
  for (const name of createdFunctions) {
    await lambda.deleteLoggingFunction(name);
  }
});

describeLive('CloudWatch alarm edits, composites, tags and mute rules against the emulator', () => {
  it('should change only the edited fields of an alarm that changed since the page loaded', async () => {
    // Arrange: an alarm made with the SDK, changed with the SDK while the page shows it
    const name = uniqueName(PREFIX);
    createdMetricAlarms.push(name);
    const stopArn = 'arn:aws:automate:us-east-1:ec2:stop';
    const topicArn = 'arn:aws:sns:us-east-1:000000000000:lc-cw-al-topic';
    const first: PutMetricAlarmCommandInput = {
      AlarmName: name,
      Namespace: 'AWS/EC2',
      MetricName: 'CPUUtilization',
      Dimensions: [{ Name: 'InstanceId', Value: 'i-0123456789abcdef0' }],
      Statistic: 'Average',
      Unit: 'Percent',
      Period: 300,
      EvaluationPeriods: 1,
      Threshold: 80,
      ComparisonOperator: 'GreaterThanThreshold',
      AlarmActions: [stopArn],
    };
    const describe = async () =>
      (await getCloudWatchClient().send(new DescribeAlarmsCommand({ AlarmNames: [name] })))
        .MetricAlarms?.[0];
    await getCloudWatchClient().send(new PutMetricAlarmCommand(first));
    const loaded = {
      namespace: 'AWS/EC2',
      metricName: 'CPUUtilization',
      dimensions: [{ name: 'InstanceId', value: 'i-0123456789abcdef0' }],
      statistic: 'Average',
      period: 300,
      evaluationPeriods: 1,
      datapointsToAlarm: 1,
      threshold: 80,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      alarmActions: [stopArn],
      okActions: [],
      insufficientDataActions: [],
    };
    const elsewhere: PutMetricAlarmCommandInput = {
      ...first,
      AlarmDescription: 'Changed elsewhere',
      TreatMissingData: 'notBreaching',
      AlarmActions: [],
      OKActions: [topicArn],
    };
    await getCloudWatchClient().send(new PutMetricAlarmCommand(elsewhere));

    // Act
    const thresholdEdit = await sendJson(alarmPath(name), 'PUT', {
      ...loaded,
      threshold: 90,
      loaded,
    });
    const afterThreshold = await describe();
    const reopened = { ...loaded, threshold: 90 };
    const metricEdit = await sendJson(alarmPath(name), 'PUT', {
      ...reopened,
      metricName: 'NetworkIn',
      loaded: reopened,
    });
    const afterMetric = await describe();

    // Assert
    expect([thresholdEdit.status, metricEdit.status]).toEqual([200, 200]);
    expect(afterThreshold).toMatchObject({ ...elsewhere, Threshold: 90 });
    expect(afterMetric).toMatchObject({ MetricName: 'NetworkIn', Threshold: 90, AlarmActions: [] });
    expect(afterMetric?.Unit).toBeUndefined();
  });

  it('should edit every setting, clear the description and keep the tags', async () => {
    // Arrange
    const name = await createMetricAlarm({ description: 'first', tags: { team: 'orders' } });

    // Act
    const edited = await sendJson(alarmPath(name), 'PUT', {
      ...metricAlarmSettings(),
      threshold: 20,
      comparisonOperator: 'LessThanThreshold',
    });
    const tagsResponse = await readJson<{ tags: Record<string, string> }>(
      `${alarmPath(name)}/tags`,
    );

    // Assert
    expect(edited.status).toBe(200);
    const { alarm } = (await edited.json()) as { alarm: AlarmSummary };
    expect(alarm).toMatchObject({
      threshold: 20,
      comparisonOperator: 'LessThanThreshold',
      description: null,
    });
    expect(tagsResponse.tags).toEqual({ team: 'orders' });
  });

  it('should create and edit an anomaly detection alarm with its band width', async () => {
    // Arrange
    const metricName = uniqueName(`${PREFIX}-band`);
    anomalyMetricNames.push(metricName);
    const anomaly = {
      ...metricAlarmSettings(),
      metricName,
      threshold: undefined,
      comparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
      anomalyBandWidth: 1.5,
    };
    const name = await createMetricAlarm(anomaly);

    // Act
    const created = await readJson<{ alarm: AlarmSummary }>(alarmPath(name));
    const edited = await sendJson(alarmPath(name), 'PUT', {
      ...anomaly,
      comparisonOperator: 'GreaterThanUpperThreshold',
      anomalyBandWidth: 3,
    });

    // Assert
    expect(created.alarm).toMatchObject({
      metricName,
      statistic: 'Average',
      period: 60,
      threshold: null,
      comparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
      anomalyBandWidth: 1.5,
    });
    expect(edited.status).toBe(200);
    const { alarm } = (await edited.json()) as { alarm: AlarmSummary };
    expect(alarm).toMatchObject({
      metricName,
      comparisonOperator: 'GreaterThanUpperThreshold',
      anomalyBandWidth: 3,
    });
  });

  it('should create and edit a math alarm with a wall clock window and a warm-up', async () => {
    // Arrange
    const namespace = `Playground/${PREFIX}`;
    const math = {
      expression: 'm1 + m2',
      label: 'Total load',
      metrics: [
        { id: 'm1', namespace, metricName: 'Load', dimensions: [], statistic: 'Sum' },
        { id: 'm2', namespace, metricName: 'Spare', dimensions: [], statistic: 'Maximum' },
      ],
    };
    const settings = {
      ...metricAlarmSettings(),
      statistic: 'Sum',
      math,
      wallClockWindow: { timezone: 'Europe/Athens' },
      warmUp: { minutes: 30, waitForFullPeriod: true },
    };
    const name = await createMetricAlarm(settings);

    // Act
    const created = await readJson<{ alarm: AlarmSummary }>(alarmPath(name));
    const edited = await sendJson(alarmPath(name), 'PUT', {
      ...metricAlarmSettings(),
      statistic: 'Sum',
      math: { ...math, expression: 'm1 * 2', metrics: [math.metrics[0]] },
    });
    const badExpression = await sendJson(alarmPath(name), 'PUT', {
      ...settings,
      math: { ...math, expression: 'm1 +* 2' },
    });

    // Assert
    expect(created.alarm).toMatchObject({
      metricName: 'Load',
      statistic: 'Sum',
      period: 60,
      threshold: 10,
      math,
      wallClockWindow: { timezone: 'Europe/Athens' },
      warmUp: { minutes: 30, waitForFullPeriod: true },
      evaluationState: 'IN_WARM_UP',
    });
    expect(edited.status).toBe(200);
    const { alarm } = (await edited.json()) as { alarm: AlarmSummary };
    expect(alarm).toMatchObject({
      math: { expression: 'm1 * 2', metrics: [math.metrics[0]] },
      wallClockWindow: null,
      warmUp: null,
      evaluationState: null,
    });
    expect(badExpression.status).toBe(HTTP_BAD_REQUEST);
    expect(((await badExpression.json()) as { error: { message: string } }).error.message).toBe(
      "Error in expression 'e1': Invalid syntax",
    );
  });

  it('should refuse a wall clock window on a period it does not support', async () => {
    // Act
    const response = await sendJson('/api/cloudwatch/alarms', 'POST', {
      name: uniqueName(PREFIX),
      ...metricAlarmSettings(),
      period: 120,
      wallClockWindow: {},
    });

    // Assert
    expect(response.status).toBe(HTTP_BAD_REQUEST);
  });

  it('should replace the tags of an alarm', async () => {
    // Arrange
    const name = await createMetricAlarm({ tags: { team: 'orders', old: 'yes' } });

    // Act
    const saved = await sendJson(`${alarmPath(name)}/tags`, 'PUT', {
      tags: { team: 'checkout', tier: 'gold' },
    });

    // Assert
    expect(saved.status).toBe(HTTP_NO_CONTENT);
    const { tags } = await readJson<{ tags: Record<string, string> }>(`${alarmPath(name)}/tags`);
    expect(tags).toEqual({ team: 'checkout', tier: 'gold' });
  });

  it('should create a composite alarm, list its children and parents and protect them', async () => {
    // Arrange
    const child = await createMetricAlarm();
    const suppressor = await createMetricAlarm();
    const name = uniqueName(PREFIX);

    // Act
    const created = await sendJson('/api/cloudwatch/composite-alarms', 'POST', {
      name,
      description: 'Checkout health',
      alarmRule: `ALARM("${child}") OR ALARM("${suppressor}")`,
      alarmActions: [],
      okActions: [],
      insufficientDataActions: [],
      actionsSuppressor: suppressor,
      actionsSuppressorWaitPeriod: 120,
      actionsSuppressorExtensionPeriod: 60,
      tags: { team: 'checkout' },
    });
    createdCompositeAlarms.push(name);
    const deleteChild = await app.request(alarmPath(child), { method: 'DELETE' });

    // Assert
    expect(created.status).toBe(201);
    const { alarm } = (await created.json()) as { alarm: AlarmSummary };
    expect(alarm).toMatchObject({
      type: 'CompositeAlarm',
      actionsSuppressor: suppressor,
      actionsSuppressorWaitPeriod: 120,
    });
    const { alarms: children } = await readJson<{ alarms: AlarmSummary[] }>(
      `${alarmPath(name)}/children`,
    );
    expect(children.map((entry) => entry.name).sort()).toEqual([child, suppressor].sort());
    const { alarms: parents } = await readJson<{ alarms: AlarmSummary[] }>(
      `${alarmPath(child)}/parents`,
    );
    expect(parents.map((entry) => entry.name)).toEqual([name]);
    const { alarms: listed } = await readJson<{ alarms: AlarmSummary[] }>('/api/cloudwatch/alarms');
    expect(listed.find((entry) => entry.name === name)?.type).toBe('CompositeAlarm');
    expect(deleteChild.status).toBe(HTTP_CONFLICT);
    const { error } = (await deleteChild.json()) as { error: { message: string } };
    expect(error.message).toContain("can't be deleted while a composite alarm's rule uses it");
  });

  it('should list a parent alarm with its own state and last update', async () => {
    // Arrange: the child is in alarm, so the composite over it is too
    const child = await createMetricAlarm();
    await getCloudWatchClient().send(
      new SetAlarmStateCommand({ AlarmName: child, StateValue: 'ALARM', StateReason: 'test' }),
    );
    const name = uniqueName(PREFIX);
    const created = await sendJson('/api/cloudwatch/composite-alarms', 'POST', {
      name,
      alarmRule: `ALARM("${child}")`,
      alarmActions: [],
      okActions: [],
      insufficientDataActions: [],
    });
    createdCompositeAlarms.push(name);
    expect(created.status).toBe(201);

    // Act
    const { alarms: parents } = await readJson<{ alarms: AlarmSummary[] }>(
      `${alarmPath(child)}/parents`,
    );

    // Assert
    expect(parents).toHaveLength(1);
    expect(parents[0]).toMatchObject({ name, state: 'ALARM', alarmRule: `ALARM("${child}")` });
    expect(parents[0]?.stateUpdatedTimestamp).not.toBeNull();
  });

  it('should refuse a composite rule that names a missing alarm', async () => {
    const response = await sendJson('/api/cloudwatch/composite-alarms', 'POST', {
      name: uniqueName(PREFIX),
      alarmRule: `ALARM("${uniqueName(PREFIX)}")`,
      alarmActions: [],
      okActions: [],
      insufficientDataActions: [],
    });

    expect(response.status).toBe(HTTP_BAD_REQUEST);
  });

  it('should create, read, list and delete a mute rule', async () => {
    // Arrange
    const target = await createMetricAlarm();
    const name = uniqueName(PREFIX);

    // Act
    const created = await sendJson('/api/cloudwatch/alarm-mute-rules', 'POST', {
      name,
      description: 'Nightly backup',
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'Europe/Athens',
      alarmNames: [target],
    });
    createdMuteRules.push(name);
    const repeated = await sendJson('/api/cloudwatch/alarm-mute-rules', 'POST', {
      name,
      expression: 'cron(0 3 * * *)',
      duration: 'PT1H',
      alarmNames: [],
    });

    // Assert
    expect(created.status).toBe(201);
    const { muteRule } = (await created.json()) as { muteRule: MuteRuleDetail };
    expect(muteRule).toMatchObject({
      name,
      muteType: 'recurring',
      timezone: 'Europe/Athens',
      alarmNames: [target],
    });
    expect(repeated.status).toBe(HTTP_CONFLICT);
    const { muteRules } = await readJson<{ muteRules: MuteRuleSummary[] }>(
      '/api/cloudwatch/alarm-mute-rules',
    );
    expect(muteRules.map((rule) => rule.name)).toContain(name);
    const rulePath = `/api/cloudwatch/alarm-mute-rules/${encodeURIComponent(name)}`;
    expect((await app.request(rulePath, { method: 'DELETE' })).status).toBe(HTTP_NO_CONTENT);
    expect((await app.request(rulePath)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should edit a mute rule, clearing the settings the edit leaves out', async () => {
    // Arrange
    const target = await createMetricAlarm();
    const name = uniqueName(PREFIX);
    const rulePath = `/api/cloudwatch/alarm-mute-rules/${encodeURIComponent(name)}`;
    await sendJson('/api/cloudwatch/alarm-mute-rules', 'POST', {
      name,
      description: 'Nightly backup',
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      alarmNames: [target],
      startDate: '2030-01-01T00:00:00Z',
    });
    createdMuteRules.push(name);

    // Act
    const edited = await sendJson(rulePath, 'PUT', {
      expression: 'at(2030-06-01T18:30)',
      duration: 'P1D',
      timezone: 'Europe/Athens',
      alarmNames: [target],
    });
    const editedMissing = await sendJson(`${rulePath}-missing`, 'PUT', {
      expression: 'cron(0 2 * * *)',
      duration: 'PT1H',
      alarmNames: [],
    });

    // Assert
    expect(edited.status).toBe(200);
    const { muteRule } = (await edited.json()) as { muteRule: MuteRuleDetail };
    expect(muteRule).toMatchObject({
      name,
      description: null,
      expression: 'at(2030-06-01T18:30)',
      muteType: 'one-time',
      duration: 'P1D',
      timezone: 'Europe/Athens',
      startDate: null,
    });
    expect(editedMissing.status).toBe(HTTP_NOT_FOUND);
    expect((await app.request(`${rulePath}-missing`)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should turn a recurring mute rule with a start date into a one-time rule', async () => {
    // Arrange: the dates as the form writes them, without milliseconds
    const target = await createMetricAlarm();
    const name = uniqueName('lc-eve-mute');
    const rulePath = `/api/cloudwatch/alarm-mute-rules/${encodeURIComponent(name)}`;
    const shared = { duration: 'PT2H', timezone: 'UTC', alarmNames: [target] };
    const loaded = {
      ...shared,
      expression: 'cron(0 2 * * *)',
      startDate: '2030-01-01T00:00:00Z',
    };
    await sendJson('/api/cloudwatch/alarm-mute-rules', 'POST', { name, ...loaded });
    createdMuteRules.push(name);

    // Act
    const edited = await sendJson(rulePath, 'PUT', {
      ...shared,
      expression: 'at(2030-06-01T18:30)',
      loaded,
    });

    // Assert
    expect(edited.status).toBe(200);
    const { muteRule } = await readJson<{ muteRule: MuteRuleDetail }>(rulePath);
    expect(muteRule).toMatchObject({ expression: 'at(2030-06-01T18:30)', startDate: null });
  });

  it('should change only the edited fields of a mute rule that changed meanwhile', async () => {
    // Arrange
    const [target, added] = [await createMetricAlarm(), await createMetricAlarm()];
    const name = uniqueName('lc-eve-mute');
    const rulePath = `/api/cloudwatch/alarm-mute-rules/${encodeURIComponent(name)}`;
    const loaded = {
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'UTC',
      expireDate: '2030-01-01T00:00:00.000Z',
    };
    await getCloudWatchClient().send(
      new PutAlarmMuteRuleCommand({
        Name: name,
        Description: 'set meanwhile',
        Rule: { Schedule: { Expression: loaded.expression, Duration: 'PT2H', Timezone: 'UTC' } },
        MuteTargets: { AlarmNames: [target, added] },
        ExpireDate: new Date(loaded.expireDate),
      }),
    );
    createdMuteRules.push(name);
    const { muteRule: before } = await readJson<{ muteRule: MuteRuleDetail }>(rulePath);

    // Act
    const saved = await sendJson(rulePath, 'PUT', {
      ...loaded,
      duration: 'PT3H',
      alarmNames: [target],
      loaded: { ...loaded, alarmNames: [target] },
    });

    // Assert
    expect(saved.status).toBe(200);
    const { muteRule: after } = await readJson<{ muteRule: MuteRuleDetail }>(rulePath);
    expect(after).toEqual({
      ...before,
      duration: 'PT3H',
      lastUpdatedTimestamp: after.lastUpdatedTimestamp,
    });
  });

  it('should list an alarm as muted while a one-time rule is active', async () => {
    // Arrange
    const target = await createMetricAlarm();
    const name = uniqueName(PREFIX);
    const startedMinuteAgo = new Date(Date.now() - 60_000).toISOString().slice(0, 16);

    // Act
    const created = await sendJson('/api/cloudwatch/alarm-mute-rules', 'POST', {
      name,
      expression: `at(${startedMinuteAgo})`,
      duration: 'PT1H',
      alarmNames: [target],
    });
    createdMuteRules.push(name);

    // Assert
    expect(created.status).toBe(201);
    const { mutedAlarms } = await readJson<{
      mutedAlarms: { alarmName: string; muteRuleNames: string[] }[];
    }>('/api/cloudwatch/muted-alarms');
    expect(mutedAlarms).toContainEqual({ alarmName: target, muteRuleNames: [name] });
  });

  it(
    'should remove its own grant when an edit drops the function or the alarm is deleted',
    async () => {
      // Arrange: two alarms invoke the function, and the function has a statement of its own
      const functionName = uniqueName(PREFIX);
      createdFunctions.push(functionName);
      const functionArn = await lambda.createLoggingFunction(functionName);
      const ownStatement = await app.request(
        `/api/lambda/functions/${encodeURIComponent(functionName)}/policy/statements`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            statementId: 'lc-cw-al-own',
            principal: 'lambda.alarms.cloudwatch.amazonaws.com',
            action: 'lambda:InvokeFunction',
          }),
        },
      );
      expect(ownStatement.status).toBe(201);
      const edited = await createMetricAlarm({ alarmActions: [functionArn] });
      const deleted = await createMetricAlarm({ okActions: [functionArn] });

      // Act
      const keptOnEdit = await sendJson(alarmPath(edited), 'PUT', {
        ...metricAlarmSettings(),
        okActions: [functionArn],
      });
      const statementsAfterMove = await lambda.functionStatementIds(functionName);
      const dropped = await sendJson(alarmPath(edited), 'PUT', metricAlarmSettings());
      const deleteResponse = await app.request(alarmPath(deleted), { method: 'DELETE' });

      // Assert
      expect(keptOnEdit.status).toBe(200);
      expect(statementsAfterMove).toContain(alarmStatementId(edited));
      expect(dropped.status).toBe(200);
      expect(deleteResponse.status).toBe(HTTP_NO_CONTENT);
      expect(await lambda.functionStatementIds(functionName)).toEqual(['lc-cw-al-own']);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should let the alarm invoke a Lambda action and remove the grant when the put fails',
    async () => {
      // Arrange
      const functionName = uniqueName(PREFIX);
      createdFunctions.push(functionName);
      const functionArn = await lambda.createLoggingFunction(functionName);

      // Act
      const name = await createMetricAlarm({ alarmActions: [functionArn] });
      await getCloudWatchClient().send(
        new SetAlarmStateCommand({ AlarmName: name, StateValue: 'ALARM', StateReason: 'test' }),
      );
      const failedName = uniqueName(PREFIX);
      const failed = await sendJson('/api/cloudwatch/alarms', 'POST', {
        name: failedName,
        ...metricAlarmSettings([functionArn, 'arn:aws:automate:us-east-1:ec2:stop']),
      });

      // Assert
      const statements = await lambda.functionStatementIds(functionName);
      expect(statements).toContain(alarmStatementId(name));
      expect(await lambda.waitForLogMessage(functionName, name)).toBe(true);
      expect(failed.status).toBe(HTTP_BAD_REQUEST);
      expect(statements).not.toContain(alarmStatementId(failedName));
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );
});
