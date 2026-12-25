import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  DescribeAlarmContributorsCommand,
  DescribeAlarmHistoryCommand,
  DescribeAlarmsCommand,
  DisableAlarmActionsCommand,
  EnableAlarmActionsCommand,
  ListTagsForResourceCommand,
  PutCompositeAlarmCommand,
  PutLogAlarmCommand,
  PutMetricAlarmCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlarmActionAccess } from './alarm-action-access.js';
import type { LogAlarmRoles } from './log-alarm-roles.js';
import {
  type CreateAlarmInput,
  type CreateLogAlarmInput,
  type LogAlarmSettings,
  type MetricAlarmSettings,
  createAlarmsService,
  toAlarmSummary,
  toLogAlarmSummary,
} from './alarms-service.js';

const ALARM_NAME = 'orders-latency';
const UPDATED = new Date('2026-11-15T08:00:00.000Z');
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:alerts';

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createAlarmsService(() => new CloudWatchClient({ region: 'us-east-1' }));

const describedAlarm = {
  AlarmName: ALARM_NAME,
  AlarmArn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${ALARM_NAME}`,
  StateValue: 'ALARM' as const,
  StateReason: 'Threshold Crossed',
  StateUpdatedTimestamp: UPDATED,
  AlarmConfigurationUpdatedTimestamp: UPDATED,
  ActionsEnabled: true,
  AlarmActions: [TOPIC_ARN],
  OKActions: [],
  InsufficientDataActions: [],
  Namespace: 'Playground/orders',
  MetricName: 'Latency',
  Dimensions: [{ Name: 'Api', Value: 'orders' }],
  Statistic: 'Average' as const,
  Period: 300,
  EvaluationPeriods: 1,
  Threshold: 10,
  ComparisonOperator: 'GreaterThanThreshold' as const,
};

const COMPOSITE_NAME = 'checkout-health';
const describedComposite = {
  AlarmName: COMPOSITE_NAME,
  AlarmArn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${COMPOSITE_NAME}`,
  AlarmRule: `ALARM("${ALARM_NAME}")`,
  StateValue: 'OK' as const,
  ActionsEnabled: true,
  AlarmActions: [],
  OKActions: [],
  InsufficientDataActions: [],
  ActionsSuppressor: ALARM_NAME,
  ActionsSuppressorWaitPeriod: 120,
  ActionsSuppressorExtensionPeriod: 60,
};

const LOG_ALARM_NAME = 'orders-errors';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/log-alarms';
const describedLogAlarm = {
  AlarmName: LOG_ALARM_NAME,
  AlarmArn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${LOG_ALARM_NAME}`,
  StateValue: 'OK' as const,
  ActionsEnabled: true,
  AlarmActions: [TOPIC_ARN],
  OKActions: [],
  InsufficientDataActions: [],
  ScheduledQueryConfiguration: {
    QueryString: 'fields @message | filter @message like /ERROR/',
    LogGroupIdentifiers: ['/orders'],
    ScheduledQueryRoleARN: ROLE_ARN,
    ScheduleConfiguration: { ScheduleExpression: 'rate(5 minutes)', StartTimeOffset: 300 },
    AggregationExpression: 'count(*)',
  },
  QueryResultsToEvaluate: 3,
  QueryResultsToAlarm: 2,
  Threshold: 5,
  ComparisonOperator: 'GreaterThanThreshold' as const,
};

const createInput: CreateAlarmInput = {
  name: ALARM_NAME,
  description: 'Orders are slow',
  namespace: 'Playground/orders',
  metricName: 'Latency',
  dimensions: [{ name: 'Api', value: 'orders' }],
  statistic: 'p90',
  period: 300,
  evaluationPeriods: 3,
  datapointsToAlarm: 2,
  threshold: 10,
  comparisonOperator: 'GreaterThanThreshold',
  treatMissingData: 'breaching',
  alarmActions: [TOPIC_ARN],
  okActions: [],
  insufficientDataActions: [],
};

describe('alarms service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  describe('toAlarmSummary', () => {
    it('should map the alarm with its defaults', () => {
      expect(toAlarmSummary(describedAlarm)).toEqual({
        name: ALARM_NAME,
        arn: describedAlarm.AlarmArn,
        type: 'MetricAlarm',
        description: null,
        state: 'ALARM',
        stateReason: 'Threshold Crossed',
        stateUpdatedTimestamp: UPDATED.toISOString(),
        configurationUpdatedTimestamp: UPDATED.toISOString(),
        actionsEnabled: true,
        alarmActions: [TOPIC_ARN],
        okActions: [],
        insufficientDataActions: [],
        namespace: 'Playground/orders',
        metricName: 'Latency',
        dimensions: [{ name: 'Api', value: 'orders' }],
        statistic: 'Average',
        period: 300,
        unit: null,
        evaluationPeriods: 1,
        datapointsToAlarm: null,
        threshold: 10,
        comparisonOperator: 'GreaterThanThreshold',
        treatMissingData: 'missing',
        alarmRule: null,
        actionsSuppressor: null,
        actionsSuppressorWaitPeriod: null,
        actionsSuppressorExtensionPeriod: null,
        actionsSuppressedBy: null,
        actionsSuppressedReason: null,
        anomalyBandWidth: null,
        math: null,
        insightsQuery: null,
        wallClockWindow: null,
        warmUp: null,
        evaluationState: null,
        logQuery: null,
      });
    });

    it('should read a metric math alarm with its metrics, window and warm-up', () => {
      // Act
      const alarm = toAlarmSummary({
        ...describedAlarm,
        Namespace: undefined,
        MetricName: undefined,
        Dimensions: undefined,
        Statistic: undefined,
        Period: undefined,
        Metrics: [
          {
            Id: 'm1',
            ReturnData: false,
            MetricStat: {
              Metric: { Namespace: 'Playground/orders', MetricName: 'Errors', Dimensions: [] },
              Period: 60,
              Stat: 'Sum',
            },
          },
          {
            Id: 'm2',
            ReturnData: false,
            MetricStat: {
              Metric: { Namespace: 'Playground/orders', MetricName: 'Requests' },
              Period: 60,
              Stat: 'Sum',
            },
          },
          { Id: 'e1', Expression: 'm1 * 100 / m2', Label: 'Error rate', ReturnData: true },
        ],
        EvaluationWindow: { WallClockWindow: { Timezone: 'Europe/Athens' } },
        WarmUpConfiguration: { WarmUpPeriodDurationInMinutes: 30 },
        EvaluationState: 'IN_WARM_UP' as never,
      });

      // Assert
      expect(alarm).toMatchObject({
        namespace: 'Playground/orders',
        metricName: 'Errors',
        statistic: 'Sum',
        period: 60,
        math: {
          expression: 'm1 * 100 / m2',
          label: 'Error rate',
          metrics: [
            { id: 'm1', metricName: 'Errors', dimensions: [], statistic: 'Sum' },
            { id: 'm2', metricName: 'Requests', dimensions: [], statistic: 'Sum' },
          ],
        },
        wallClockWindow: { timezone: 'Europe/Athens' },
        warmUp: { minutes: 30, waitForFullPeriod: false },
        evaluationState: 'IN_WARM_UP',
      });
    });

    it('should read the query and period of an alarm on a Metrics Insights query', () => {
      // Act
      const alarm = toAlarmSummary({
        ...describedAlarm,
        Namespace: undefined,
        MetricName: undefined,
        Period: undefined,
        Metrics: [
          { Id: 'q1', Expression: 'SELECT SUM(Errors) FROM x', Label: 'Errors', Period: 60 },
        ],
      });

      // Assert
      expect(alarm).toMatchObject({
        math: null,
        metricName: null,
        period: 60,
        insightsQuery: { query: 'SELECT SUM(Errors) FROM x', label: 'Errors' },
      });
    });

    it('should show an extended statistic as the statistic', () => {
      const alarm = toAlarmSummary({
        ...describedAlarm,
        Statistic: undefined,
        ExtendedStatistic: 'p90',
      });

      expect(alarm.statistic).toBe('p90');
    });

    it('should read the metric and band width of an anomaly detection alarm', () => {
      const alarm = toAlarmSummary({
        ...describedAlarm,
        Namespace: undefined,
        MetricName: undefined,
        Dimensions: [],
        Statistic: undefined,
        Period: undefined,
        Threshold: undefined,
        ComparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
        ThresholdMetricId: 'ad1',
        Metrics: [
          {
            Id: 'm1',
            ReturnData: true,
            MetricStat: {
              Metric: {
                Namespace: 'Playground/orders',
                MetricName: 'Latency',
                Dimensions: [{ Name: 'Api', Value: 'orders' }],
              },
              Period: 60,
              Stat: 'p90',
            },
          },
          { Id: 'ad1', Expression: 'ANOMALY_DETECTION_BAND(m1, 1.5)', ReturnData: true },
        ],
      });

      expect(alarm).toMatchObject({
        namespace: 'Playground/orders',
        metricName: 'Latency',
        dimensions: [{ name: 'Api', value: 'orders' }],
        statistic: 'p90',
        period: 60,
        threshold: null,
        anomalyBandWidth: 1.5,
      });
    });

    it('should leave the metric of other metric math empty', () => {
      const alarm = toAlarmSummary({
        ...describedAlarm,
        Namespace: undefined,
        MetricName: undefined,
        ThresholdMetricId: undefined,
        Metrics: [{ Id: 'e1', Expression: 'SUM(METRICS())', ReturnData: true }],
      });

      expect(alarm).toMatchObject({ namespace: null, metricName: null, anomalyBandWidth: null });
    });

    it('should map a log alarm with its query and M out of N query results', () => {
      expect(toLogAlarmSummary(describedLogAlarm)).toMatchObject({
        name: LOG_ALARM_NAME,
        type: 'LogAlarm',
        state: 'OK',
        namespace: null,
        metricName: null,
        evaluationPeriods: 3,
        datapointsToAlarm: 2,
        threshold: 5,
        comparisonOperator: 'GreaterThanThreshold',
        treatMissingData: 'missing',
        logQuery: {
          queryString: 'fields @message | filter @message like /ERROR/',
          logGroupNames: ['/orders'],
          roleArn: ROLE_ARN,
          scheduleExpression: 'rate(5 minutes)',
          startTimeOffset: 300,
          endTimeOffset: 0,
          aggregationExpression: 'count(*)',
        },
      });
    });
  });

  describe('listAlarms', () => {
    it('should ask for every type of alarm in the given state, sorted by name', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        MetricAlarms: [describedAlarm],
        CompositeAlarms: [describedComposite],
        LogAlarms: [describedLogAlarm],
      });

      // Act
      const alarms = await service.listAlarms('ALARM');

      // Assert
      expect(alarms.map((alarm) => [alarm.name, alarm.type])).toEqual([
        [COMPOSITE_NAME, 'CompositeAlarm'],
        [LOG_ALARM_NAME, 'LogAlarm'],
        [ALARM_NAME, 'MetricAlarm'],
      ]);
      expect(cloudwatchMock.commandCalls(DescribeAlarmsCommand)[0]?.args[0].input).toMatchObject({
        AlarmTypes: ['MetricAlarm', 'CompositeAlarm', 'LogAlarm'],
        StateValue: 'ALARM',
      });
    });
  });

  describe('getAlarm', () => {
    it('should answer 404 when DescribeAlarms finds nothing', async () => {
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });

      await expect(service.getAlarm('missing')).rejects.toMatchObject({
        name: 'ResourceNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    });
  });

  describe('createAlarm', () => {
    it('should send a percentile as ExtendedStatistic with every setting', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({ MetricAlarms: [] })
        .resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      const alarm = await service.createAlarm(createInput);

      // Assert
      expect(alarm.name).toBe(ALARM_NAME);
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toEqual({
        AlarmName: ALARM_NAME,
        AlarmDescription: 'Orders are slow',
        Namespace: 'Playground/orders',
        MetricName: 'Latency',
        Dimensions: [{ Name: 'Api', Value: 'orders' }],
        Statistic: undefined,
        ExtendedStatistic: 'p90',
        Period: 300,
        EvaluationPeriods: 3,
        DatapointsToAlarm: 2,
        Threshold: 10,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'breaching',
        ActionsEnabled: true,
        AlarmActions: [TOPIC_ARN],
        OKActions: [],
        InsufficientDataActions: [],
      });
    });

    it('should put an anomaly detection alarm as the metric and its band', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({ MetricAlarms: [] })
        .resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.createAlarm({
        ...createInput,
        threshold: undefined,
        comparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
        anomalyBandWidth: 1.5,
      });

      // Assert
      const input = cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input;
      expect(input).toMatchObject({
        AlarmName: ALARM_NAME,
        ComparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
        ThresholdMetricId: 'ad1',
        Metrics: [
          {
            Id: 'm1',
            ReturnData: true,
            MetricStat: {
              Metric: {
                Namespace: 'Playground/orders',
                MetricName: 'Latency',
                Dimensions: [{ Name: 'Api', Value: 'orders' }],
              },
              Period: 300,
              Stat: 'p90',
            },
          },
          {
            Id: 'ad1',
            Expression: 'ANOMALY_DETECTION_BAND(m1, 1.5)',
            Label: 'Latency (expected)',
            ReturnData: true,
          },
        ],
      });
      expect(input).not.toHaveProperty('Threshold');
      expect(input).not.toHaveProperty('Namespace');
    });

    it('should answer 409 instead of overwriting an alarm of the same name', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });

      // Act
      const creating = service.createAlarm(createInput);

      // Assert
      await expect(creating).rejects.toMatchObject({
        name: 'ResourceAlreadyExistsException',
        $metadata: { httpStatusCode: 409 },
      });
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)).toHaveLength(0);
    });
  });

  describe('log alarms', () => {
    const NEW_ROLE_ARN = 'arn:aws:iam::000000000000:role/CloudWatchLogAlarmRole_ab12';
    const logAlarmSettings: LogAlarmSettings = {
      description: 'Errors in the orders API',
      queryString: 'fields @message | filter @message like /ERROR/',
      logGroupNames: ['/orders'],
      role: { newRoleName: 'CloudWatchLogAlarmRole_ab12' },
      scheduleExpression: 'rate(5 minutes)',
      startTimeOffset: 600,
      endTimeOffset: 60,
      aggregationExpression: 'count(*)',
      queryResultsToEvaluate: 3,
      queryResultsToAlarm: 2,
      threshold: 5,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'notBreaching',
      alarmActions: [TOPIC_ARN],
      okActions: [],
      insufficientDataActions: [],
    };
    const logAlarmInput: CreateLogAlarmInput = {
      name: LOG_ALARM_NAME,
      ...logAlarmSettings,
      tags: { team: 'orders' },
    };

    function createRoles() {
      const undo = vi.fn().mockResolvedValue(undefined);
      const roles: LogAlarmRoles = {
        resolve: vi.fn().mockResolvedValue({ roleArn: NEW_ROLE_ARN, undo }),
      };
      return {
        roles,
        undo,
        logService: createAlarmsService(
          () => new CloudWatchClient({ region: 'us-east-1' }),
          undefined,
          roles,
        ),
      };
    }

    it('should create the role and send every setting of the alarm', async () => {
      // Arrange
      const { logService, roles, undo } = createRoles();
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({})
        .resolves({ LogAlarms: [describedLogAlarm] });
      cloudwatchMock.on(PutLogAlarmCommand).resolves({});

      // Act
      const alarm = await logService.createLogAlarm(logAlarmInput);

      // Assert
      expect(alarm.type).toBe('LogAlarm');
      expect(roles.resolve).toHaveBeenCalledWith({ newRoleName: 'CloudWatchLogAlarmRole_ab12' });
      expect(undo).not.toHaveBeenCalled();
      expect(cloudwatchMock.commandCalls(PutLogAlarmCommand)[0]?.args[0].input).toEqual({
        AlarmName: LOG_ALARM_NAME,
        AlarmDescription: 'Errors in the orders API',
        ScheduledQueryConfiguration: {
          QueryString: 'fields @message | filter @message like /ERROR/',
          LogGroupIdentifiers: ['/orders'],
          ScheduledQueryRoleARN: NEW_ROLE_ARN,
          ScheduleConfiguration: {
            ScheduleExpression: 'rate(5 minutes)',
            StartTimeOffset: 600,
            EndTimeOffset: 60,
          },
          AggregationExpression: 'count(*)',
        },
        QueryResultsToEvaluate: 3,
        QueryResultsToAlarm: 2,
        Threshold: 5,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'notBreaching',
        ActionsEnabled: true,
        AlarmActions: [TOPIC_ARN],
        OKActions: [],
        InsufficientDataActions: [],
        Tags: [{ Key: 'team', Value: 'orders' }],
      });
    });

    it('should delete the new role when the alarm is refused', async () => {
      // Arrange
      const { logService, undo } = createRoles();
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({});
      cloudwatchMock
        .on(PutLogAlarmCommand)
        .rejects(Object.assign(new Error('refused'), { name: 'ValidationException' }));

      // Act
      const creating = logService.createLogAlarm(logAlarmInput);

      // Assert
      await expect(creating).rejects.toThrow('refused');
      expect(undo).toHaveBeenCalledOnce();
    });

    it('should make no role when the name is taken', async () => {
      // Arrange
      const { logService, roles } = createRoles();
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });

      // Act
      const creating = logService.createLogAlarm(logAlarmInput);

      // Assert
      await expect(creating).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
      expect(roles.resolve).not.toHaveBeenCalled();
    });

    it('should edit only a log alarm, keeping its actions setting', async () => {
      // Arrange
      const { logService } = createRoles();
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ LogAlarms: [{ ...describedLogAlarm, ActionsEnabled: false }] });
      cloudwatchMock.on(PutLogAlarmCommand).resolves({});

      // Act
      await logService.updateLogAlarm(LOG_ALARM_NAME, logAlarmSettings);
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });
      const editingMetricAlarm = logService.updateLogAlarm(ALARM_NAME, logAlarmSettings);

      // Assert
      expect(cloudwatchMock.commandCalls(PutLogAlarmCommand)[0]?.args[0].input).toMatchObject({
        ActionsEnabled: false,
        Tags: undefined,
      });
      await expect(editingMetricAlarm).rejects.toThrow(
        `The alarm ${ALARM_NAME} is a metric alarm.`,
      );
    });
  });

  describe('deleteAlarm and setActionsEnabled', () => {
    it('should delete an existing alarm', async () => {
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(DeleteAlarmsCommand).resolves({});

      await service.deleteAlarm(ALARM_NAME);

      expect(cloudwatchMock.commandCalls(DeleteAlarmsCommand)[0]?.args[0].input).toEqual({
        AlarmNames: [ALARM_NAME],
      });
    });

    it('should answer 404 for a missing alarm instead of the emulator success', async () => {
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });

      await expect(service.setActionsEnabled('missing', false)).rejects.toMatchObject({
        $metadata: { httpStatusCode: 404 },
      });
      expect(cloudwatchMock.commandCalls(DisableAlarmActionsCommand)).toHaveLength(0);
    });

    it('should enable or disable the actions', async () => {
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });

      await service.setActionsEnabled(ALARM_NAME, true);
      await service.setActionsEnabled(ALARM_NAME, false);

      expect(cloudwatchMock.commandCalls(EnableAlarmActionsCommand)).toHaveLength(1);
      expect(cloudwatchMock.commandCalls(DisableAlarmActionsCommand)).toHaveLength(1);
    });
  });

  describe('getAlarmHistory', () => {
    it('should map each history item', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(DescribeAlarmHistoryCommand).resolves({
        AlarmHistoryItems: [
          {
            Timestamp: UPDATED,
            HistoryItemType: 'StateUpdate',
            HistorySummary: 'Alarm updated from INSUFFICIENT_DATA to ALARM',
            HistoryData: '{}',
          },
        ],
      });

      // Act
      const items = await service.getAlarmHistory(ALARM_NAME);

      // Assert
      expect(items).toEqual([
        {
          timestamp: UPDATED.toISOString(),
          type: 'StateUpdate',
          summary: 'Alarm updated from INSUFFICIENT_DATA to ALARM',
          data: '{}',
        },
      ]);
      expect(
        cloudwatchMock.commandCalls(DescribeAlarmHistoryCommand)[0]?.args[0].input,
      ).toMatchObject({
        AlarmName: ALARM_NAME,
        // A log alarm's history is listed only when AlarmTypes names log alarms
        AlarmTypes: ['MetricAlarm', 'CompositeAlarm', 'LogAlarm'],
      });
    });
  });

  describe('metric math, evaluation window and warm-up', () => {
    it('should put the metrics, the expression, a wall clock window and a warm-up', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({ MetricAlarms: [] })
        .resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.createAlarm({
        ...createInput,
        period: 60,
        math: {
          expression: 'm1 + m2',
          label: 'Total',
          metrics: [
            {
              id: 'm1',
              namespace: 'Playground/orders',
              metricName: 'A',
              dimensions: [],
              statistic: 'Sum',
            },
            {
              id: 'm2',
              namespace: 'Playground/orders',
              metricName: 'B',
              dimensions: [{ name: 'Api', value: 'orders' }],
              statistic: 'p90',
            },
          ],
        },
        wallClockWindow: { timezone: '' },
        warmUp: { minutes: 30, waitForFullPeriod: true },
      });

      // Assert
      const input = cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input;
      expect(input).toMatchObject({
        Threshold: 10,
        Metrics: [
          {
            Id: 'm1',
            ReturnData: false,
            MetricStat: {
              Metric: { Namespace: 'Playground/orders', MetricName: 'A', Dimensions: [] },
              Period: 60,
              Stat: 'Sum',
            },
          },
          {
            Id: 'm2',
            ReturnData: false,
            MetricStat: {
              Metric: { MetricName: 'B', Dimensions: [{ Name: 'Api', Value: 'orders' }] },
              Stat: 'p90',
            },
          },
          { Id: 'e1', Expression: 'm1 + m2', Label: 'Total', ReturnData: true },
        ],
        EvaluationWindow: { WallClockWindow: { Timezone: undefined } },
        WarmUpConfiguration: {
          WarmUpPeriodDurationInMinutes: 30,
          OnlyStartEvaluatingAfterWarmUpPeriodEnds: true,
        },
      });
      expect(input?.MetricName).toBeUndefined();
    });

    it('should answer a math error without the request details', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
      cloudwatchMock
        .on(PutMetricAlarmCommand)
        .rejects(
          Object.assign(
            new Error(
              "Error in expression 'e1': Invalid syntax (Service: AmazonCloudWatch; Status Code: 400; Request ID: x; Proxy: null)",
            ),
            { name: 'ValidationException' },
          ),
        );

      // Act
      const result = service.createAlarm(createInput);

      // Assert
      await expect(result).rejects.toMatchObject({
        message: "Error in expression 'e1': Invalid syntax",
      });
    });
  });

  describe('Metrics Insights query alarms', () => {
    const querySettings = {
      query: 'SELECT AVG(Latency) FROM "Playground/orders" GROUP BY Api',
      label: 'Latency by API',
      period: 60,
      evaluationPeriods: 2,
      datapointsToAlarm: 1,
      threshold: 10,
      comparisonOperator: 'GreaterThanThreshold' as const,
      warmUp: { minutes: 10, waitForFullPeriod: true },
      treatMissingData: 'missing' as const,
      alarmActions: [TOPIC_ARN],
      okActions: [],
      insufficientDataActions: [],
    };

    it('should put the query as the one query that returns data', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({})
        .resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.createQueryAlarm({ name: ALARM_NAME, ...querySettings, tags: { team: 'a' } });

      // Assert
      const input = cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input;
      expect(input).toMatchObject({
        AlarmName: ALARM_NAME,
        Metrics: [
          {
            Id: 'q1',
            Expression: querySettings.query,
            Label: 'Latency by API',
            Period: 60,
            ReturnData: true,
          },
        ],
        Threshold: 10,
        EvaluationPeriods: 2,
        DatapointsToAlarm: 1,
        WarmUpConfiguration: {
          WarmUpPeriodDurationInMinutes: 10,
          OnlyStartEvaluatingAfterWarmUpPeriodEnds: true,
        },
        Tags: [{ Key: 'team', Value: 'a' }],
      });
      expect(input?.MetricName).toBeUndefined();
      expect(input?.Period).toBeUndefined();
    });

    it('should edit the query, keeping the actions switch', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [{ ...describedAlarm, ActionsEnabled: false }] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.updateQueryAlarm(ALARM_NAME, { ...querySettings, label: undefined });

      // Assert
      const input = cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input;
      expect(input).toMatchObject({ ActionsEnabled: false, Tags: undefined });
      expect(input?.Metrics?.[0]?.Label).toBeUndefined();
    });

    it('should list the contributors in alarm with their group values', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(DescribeAlarmContributorsCommand).resolves({
        AlarmContributors: [
          {
            ContributorId: '0e32639280c9ed9f',
            ContributorAttributes: { Api: 'orders' },
            StateReason: 'Threshold Crossed',
            StateTransitionedTimestamp: UPDATED,
          },
        ],
      });

      // Act
      const contributors = await service.getContributors(ALARM_NAME);

      // Assert
      expect(contributors).toEqual([
        {
          id: '0e32639280c9ed9f',
          attributes: { Api: 'orders' },
          stateReason: 'Threshold Crossed',
          stateTransitionedTimestamp: UPDATED.toISOString(),
        },
      ]);
    });
  });

  describe('updateAlarm', () => {
    const settings: Omit<CreateAlarmInput, 'name'> = { ...createInput };
    delete (settings as Partial<CreateAlarmInput>).name;
    const editSettings: MetricAlarmSettings = { ...settings, description: undefined };
    /** The stored alarm that a page with `settings` was opened with. */
    const openedAlarm = {
      ...describedAlarm,
      Statistic: undefined,
      ExtendedStatistic: 'p90',
      EvaluationPeriods: 3,
      DatapointsToAlarm: 2,
    };

    it('should put every setting again, keeping the unit and the actions switch', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        MetricAlarms: [{ ...describedAlarm, Unit: 'Seconds', ActionsEnabled: false }],
      });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.updateAlarm(ALARM_NAME, editSettings);

      // Assert
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toMatchObject({
        AlarmName: ALARM_NAME,
        AlarmDescription: undefined,
        Unit: 'Seconds',
        ActionsEnabled: false,
        Tags: undefined,
      });
    });

    it('should put only the changes of the page on top of an alarm that changed since', async () => {
      // Arrange: the page showed the settings below, then all but the condition was changed
      const STOP_ARN = 'arn:aws:automate:us-east-1:ec2:stop';
      const loaded: MetricAlarmSettings = { ...settings, alarmActions: [TOPIC_ARN, STOP_ARN] };
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        MetricAlarms: [
          {
            ...openedAlarm,
            AlarmDescription: 'Changed elsewhere',
            Unit: 'Seconds',
            TreatMissingData: 'ignore',
            AlarmActions: [TOPIC_ARN],
            OKActions: [TOPIC_ARN],
          },
        ],
      });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.updateAlarm(ALARM_NAME, { ...loaded, threshold: 99 }, loaded);

      // Assert
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toMatchObject({
        AlarmDescription: 'Changed elsewhere',
        Threshold: 99,
        ExtendedStatistic: 'p90',
        Unit: 'Seconds',
        TreatMissingData: 'ignore',
        AlarmActions: [TOPIC_ARN],
        OKActions: [TOPIC_ARN],
      });
    });

    it('should change one action and leave the actions that were added elsewhere', async () => {
      // Arrange
      const added = `${TOPIC_ARN}-added`;
      const replacement = `${TOPIC_ARN}-new`;
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        MetricAlarms: [{ ...describedAlarm, AlarmActions: [TOPIC_ARN, added] }],
      });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.updateAlarm(
        ALARM_NAME,
        { ...editSettings, alarmActions: [replacement] },
        editSettings,
      );

      // Assert
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toMatchObject({
        AlarmActions: [added, replacement],
      });
    });

    it.each([
      ['metric', { metricName: 'Errors' }, undefined],
      ['threshold', { threshold: 11 }, 'Seconds'],
    ])('should handle the unit when the %s changes', async (_name, change, unit) => {
      // Arrange: an alarm on another metric with the old unit would never get data
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [{ ...openedAlarm, Unit: 'Seconds' }] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await service.updateAlarm(ALARM_NAME, { ...editSettings, ...change }, editSettings);

      // Assert
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input.Unit).toBe(unit);
    });

    it.each([
      [
        'its condition',
        { ComparisonOperator: 'GreaterThanUpperThreshold' as const, Threshold: undefined },
        { threshold: 11 },
      ],
      ['its periods', { EvaluationPeriods: 9, DatapointsToAlarm: 9 }, { evaluationPeriods: 4 }],
      ['the length of its period', { Period: 60 }, { threshold: 11 }],
      ['its statistic', { ExtendedStatistic: 'p50' }, { threshold: 11 }],
      ['its metric', { MetricName: 'Errors' }, { threshold: 11 }],
      ['its threshold', { Threshold: 12 }, { period: 60 }],
    ])(
      'should save nothing when the user changed the condition and somebody else %s',
      async (_name, elsewhere, change) => {
        // Arrange
        cloudwatchMock
          .on(DescribeAlarmsCommand)
          .resolves({ MetricAlarms: [{ ...openedAlarm, ...elsewhere }] });

        // Act
        const update = service.updateAlarm(
          ALARM_NAME,
          { ...editSettings, ...change },
          editSettings,
        );

        // Assert
        await expect(update).rejects.toMatchObject({
          name: 'ChangedSinceOpened',
          $metadata: { httpStatusCode: 409 },
        });
        expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)).toHaveLength(0);
      },
    );

    it('should answer 404 for a composite alarm of that name', async () => {
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ CompositeAlarms: [describedComposite] });

      await expect(service.updateAlarm(COMPOSITE_NAME, editSettings)).rejects.toMatchObject({
        message: `The alarm ${COMPOSITE_NAME} is a composite alarm.`,
        $metadata: { httpStatusCode: 404 },
      });
      expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)).toHaveLength(0);
    });
  });

  describe('Lambda actions', () => {
    const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:on-alarm';

    function serviceWithAccess() {
      const undo = vi.fn().mockResolvedValue(undefined);
      const access: AlarmActionAccess = {
        allowLambdaActions: vi.fn().mockResolvedValue(undo),
        removeLambdaAccess: vi.fn().mockResolvedValue(undefined),
      };
      const withAccess = createAlarmsService(
        () => new CloudWatchClient({ region: 'us-east-1' }),
        access,
      );
      return { access, undo, withAccess };
    }

    it('should let the alarm invoke its functions before the put', async () => {
      // Arrange
      const { access, withAccess } = serviceWithAccess();
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({ MetricAlarms: [] })
        .resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await withAccess.createAlarm({ ...createInput, okActions: [FUNCTION_ARN] });

      // Assert
      expect(access.allowLambdaActions).toHaveBeenCalledWith(ALARM_NAME, [TOPIC_ARN, FUNCTION_ARN]);
    });

    it('should remove the statements it added when the put fails', async () => {
      // Arrange
      const { undo, withAccess } = serviceWithAccess();
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
      cloudwatchMock.on(PutMetricAlarmCommand).rejects(new Error('Invalid action'));

      // Act
      const creating = withAccess.createAlarm({ ...createInput, okActions: [FUNCTION_ARN] });

      // Assert
      await expect(creating).rejects.toThrow('Invalid action');
      expect(undo).toHaveBeenCalledOnce();
    });

    it('should remove the statements of a deleted alarm from its functions', async () => {
      // Arrange
      const { access, withAccess } = serviceWithAccess();
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [{ ...describedAlarm, OKActions: [FUNCTION_ARN] }] });
      cloudwatchMock.on(DeleteAlarmsCommand).resolves({});

      // Act
      await withAccess.deleteAlarm(ALARM_NAME);

      // Assert
      expect(access.removeLambdaAccess).toHaveBeenCalledWith(ALARM_NAME, [TOPIC_ARN, FUNCTION_ARN]);
    });

    it('should keep the statements when the delete is refused', async () => {
      // Arrange
      const { access, withAccess } = serviceWithAccess();
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [{ ...describedAlarm, OKActions: [FUNCTION_ARN] }] });
      cloudwatchMock
        .on(DeleteAlarmsCommand)
        .rejects(new Error('composite alarm(s) depending on it'));

      // Act
      const deleting = withAccess.deleteAlarm(ALARM_NAME);

      // Assert
      await expect(deleting).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
      expect(access.removeLambdaAccess).not.toHaveBeenCalled();
    });

    it('should remove the statement of a function an edit no longer invokes', async () => {
      // Arrange: the function moves from the alarm actions to the OK actions, the other goes
      const OTHER_FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:other';
      const { access, withAccess } = serviceWithAccess();
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        MetricAlarms: [{ ...describedAlarm, AlarmActions: [FUNCTION_ARN, OTHER_FUNCTION_ARN] }],
      });
      cloudwatchMock.on(PutMetricAlarmCommand).resolves({});

      // Act
      await withAccess.updateAlarm(ALARM_NAME, {
        ...createInput,
        alarmActions: [],
        okActions: [FUNCTION_ARN],
      });

      // Assert
      expect(access.removeLambdaAccess).toHaveBeenCalledWith(ALARM_NAME, [OTHER_FUNCTION_ARN]);
    });
  });

  describe('composite alarms', () => {
    it('should read each parent by name for its state, not from the partial parent records', async () => {
      // Arrange: the emulator's parent records carry only the name and ARN
      cloudwatchMock
        .on(DescribeAlarmsCommand, { AlarmNames: [ALARM_NAME] })
        .resolves({ MetricAlarms: [describedAlarm] })
        .on(DescribeAlarmsCommand, { ParentsOfAlarmName: ALARM_NAME })
        .resolves({
          CompositeAlarms: [
            { AlarmName: 'zeta-health', AlarmArn: 'arn:zeta' },
            { AlarmName: COMPOSITE_NAME, AlarmArn: describedComposite.AlarmArn },
          ],
        })
        .on(DescribeAlarmsCommand, { AlarmNames: ['zeta-health', COMPOSITE_NAME] })
        .resolves({
          CompositeAlarms: [
            { ...describedComposite, StateValue: 'ALARM', StateUpdatedTimestamp: UPDATED },
          ],
        });

      // Act
      const parents = await service.getParents(ALARM_NAME);

      // Assert: the deleted zeta-health is left out
      expect(parents).toEqual([
        expect.objectContaining({
          name: COMPOSITE_NAME,
          state: 'ALARM',
          stateUpdatedTimestamp: UPDATED.toISOString(),
        }),
      ]);
    });

    it('should put the rule, actions, suppressor and tags', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolvesOnce({})
        .resolves({ CompositeAlarms: [describedComposite] });
      cloudwatchMock.on(PutCompositeAlarmCommand).resolves({});

      // Act
      const alarm = await service.createCompositeAlarm({
        name: COMPOSITE_NAME,
        alarmRule: `ALARM("${ALARM_NAME}")`,
        alarmActions: [TOPIC_ARN],
        okActions: [],
        insufficientDataActions: [],
        actionsSuppressor: ALARM_NAME,
        actionsSuppressorWaitPeriod: 120,
        actionsSuppressorExtensionPeriod: 60,
        tags: { team: 'checkout' },
      });

      // Assert
      expect(alarm).toMatchObject({
        type: 'CompositeAlarm',
        alarmRule: `ALARM("${ALARM_NAME}")`,
        actionsSuppressor: ALARM_NAME,
        metricName: null,
      });
      expect(cloudwatchMock.commandCalls(PutCompositeAlarmCommand)[0]?.args[0].input).toEqual({
        AlarmName: COMPOSITE_NAME,
        AlarmRule: `ALARM("${ALARM_NAME}")`,
        ActionsEnabled: true,
        AlarmActions: [TOPIC_ARN],
        OKActions: [],
        InsufficientDataActions: [],
        ActionsSuppressor: ALARM_NAME,
        ActionsSuppressorWaitPeriod: 120,
        ActionsSuppressorExtensionPeriod: 60,
        Tags: [{ Key: 'team', Value: 'checkout' }],
      });
    });

    it('should leave out the suppressor periods without a suppressor', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ CompositeAlarms: [describedComposite] });
      cloudwatchMock.on(PutCompositeAlarmCommand).resolves({});

      // Act
      await service.updateCompositeAlarm(COMPOSITE_NAME, {
        alarmRule: 'TRUE',
        alarmActions: [],
        okActions: [],
        insufficientDataActions: [],
        actionsSuppressorWaitPeriod: 120,
      });

      // Assert
      const input = cloudwatchMock.commandCalls(PutCompositeAlarmCommand)[0]?.args[0].input;
      expect(input?.ActionsSuppressor).toBeUndefined();
      expect(input?.ActionsSuppressorWaitPeriod).toBeUndefined();
    });

    it('should list the children with ChildrenOfAlarmName alone', async () => {
      // Arrange
      cloudwatchMock
        .on(DescribeAlarmsCommand, { AlarmNames: [COMPOSITE_NAME] })
        .resolves({ CompositeAlarms: [describedComposite] })
        .on(DescribeAlarmsCommand, { ChildrenOfAlarmName: COMPOSITE_NAME })
        .resolves({ MetricAlarms: [describedAlarm] });

      // Act
      const children = await service.getChildren(COMPOSITE_NAME);

      // Assert
      expect(children.map((child) => child.name)).toEqual([ALARM_NAME]);
      expect(cloudwatchMock.commandCalls(DescribeAlarmsCommand)[1]?.args[0].input).toEqual({
        ChildrenOfAlarmName: COMPOSITE_NAME,
      });
    });

    it('should explain in plain words that a composite alarm uses the alarm', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock
        .on(DeleteAlarmsCommand)
        .rejects(
          new Error(`Cannot delete ${ALARM_NAME} as there are composite alarm(s) depending on it.`),
        );

      // Act
      const deleting = service.deleteAlarm(ALARM_NAME);

      // Assert
      await expect(deleting).rejects.toMatchObject({
        message: `The alarm ${ALARM_NAME} can't be deleted while a composite alarm's rule uses it. Remove it from the rule or delete the composite alarm first.`,
        $metadata: { httpStatusCode: 409 },
      });
    });
  });

  describe('tags', () => {
    it('should remove dropped keys and set new or changed ones', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });
      cloudwatchMock.on(ListTagsForResourceCommand).resolves({
        Tags: [
          { Key: 'team', Value: 'orders' },
          { Key: 'old', Value: 'yes' },
        ],
      });

      // Act
      await service.setTags(ALARM_NAME, { tags: { team: 'checkout', tier: 'gold' } });

      // Assert
      expect(cloudwatchMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
        ResourceARN: describedAlarm.AlarmArn,
        TagKeys: ['old'],
      });
      expect(cloudwatchMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        ResourceARN: describedAlarm.AlarmArn,
        Tags: [
          { Key: 'team', Value: 'checkout' },
          { Key: 'tier', Value: 'gold' },
        ],
      });
    });
  });
});
