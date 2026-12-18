import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  DescribeAlarmHistoryCommand,
  DescribeAlarmsCommand,
  DisableAlarmActionsCommand,
  EnableAlarmActionsCommand,
  ListTagsForResourceCommand,
  PutCompositeAlarmCommand,
  PutMetricAlarmCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlarmActionAccess } from './alarm-action-access.js';
import {
  type CreateAlarmInput,
  type MetricAlarmSettings,
  createAlarmsService,
  toAlarmSummary,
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
    it('should ask for metric and composite alarms in the given state, sorted by name', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        MetricAlarms: [describedAlarm],
        CompositeAlarms: [describedComposite],
      });

      // Act
      const alarms = await service.listAlarms('ALARM');

      // Assert
      expect(alarms.map((alarm) => [alarm.name, alarm.type])).toEqual([
        [COMPOSITE_NAME, 'CompositeAlarm'],
        [ALARM_NAME, 'MetricAlarm'],
      ]);
      expect(cloudwatchMock.commandCalls(DescribeAlarmsCommand)[0]?.args[0].input).toMatchObject({
        AlarmTypes: ['MetricAlarm', 'CompositeAlarm'],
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

  describe('updateAlarm', () => {
    const settings: Omit<CreateAlarmInput, 'name'> = { ...createInput };
    delete (settings as Partial<CreateAlarmInput>).name;
    const editSettings: MetricAlarmSettings = { ...settings, description: undefined };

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
  });

  describe('composite alarms', () => {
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
      await service.setTags(ALARM_NAME, { team: 'checkout', tier: 'gold' });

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
