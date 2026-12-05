import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  DescribeAlarmHistoryCommand,
  DescribeAlarmsCommand,
  DisableAlarmActionsCommand,
  EnableAlarmActionsCommand,
  PutMetricAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { type CreateAlarmInput, createAlarmsService, toAlarmSummary } from './alarms-service.js';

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
        evaluationPeriods: 1,
        datapointsToAlarm: null,
        threshold: 10,
        comparisonOperator: 'GreaterThanThreshold',
        treatMissingData: 'missing',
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
  });

  describe('listAlarms', () => {
    it('should ask for metric alarms in the given state', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [describedAlarm] });

      // Act
      const alarms = await service.listAlarms('ALARM');

      // Assert
      expect(alarms.map((alarm) => alarm.name)).toEqual([ALARM_NAME]);
      expect(cloudwatchMock.commandCalls(DescribeAlarmsCommand)[0]?.args[0].input).toMatchObject({
        AlarmTypes: ['MetricAlarm'],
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
    });
  });
});
