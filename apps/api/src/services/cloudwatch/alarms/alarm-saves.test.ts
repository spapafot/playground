import {
  CloudWatchClient,
  type CompositeAlarm,
  DescribeAlarmsCommand,
  type LogAlarm,
  type MetricAlarm,
  PutCompositeAlarmCommand,
  PutLogAlarmCommand,
  PutMetricAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  type CompositeAlarmSettings,
  createAlarmsService,
  type LogAlarmSettings,
  type MetricAlarmSettings,
  type QueryAlarmSettings,
} from './alarms-service.js';

const ALARM_NAME = 'orders-latency';
const ADDED_TOPIC = 'arn:aws:sns:us-east-1:000000000000:added-elsewhere';
const TOPIC = 'arn:aws:sns:us-east-1:000000000000:alerts';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/log-alarms';
const ACTION_CONFIGURATION = { AlarmTagsPropagation: { Enabled: true, IncludedTagKeys: ['team'] } };
const NO_ACTIONS = { alarmActions: [], okActions: [], insufficientDataActions: [] };
const CHANGED_SINCE_OPENED = {
  name: 'ChangedSinceOpened',
  $metadata: { httpStatusCode: 409 },
};

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createAlarmsService(() => new CloudWatchClient({ region: 'us-east-1' }));

const EVALUATION = {
  AlarmName: ALARM_NAME,
  ActionsEnabled: true,
  EvaluationPeriods: 1,
  Threshold: 10,
  ComparisonOperator: 'GreaterThanThreshold' as const,
};
const SHARED_SETTINGS = {
  evaluationPeriods: 1,
  datapointsToAlarm: 1,
  threshold: 10,
  comparisonOperator: 'GreaterThanThreshold' as const,
  treatMissingData: 'missing' as const,
  ...NO_ACTIONS,
};

function storeMetricAlarm(alarm: MetricAlarm): void {
  cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [alarm] });
  cloudwatchMock.on(PutMetricAlarmCommand).resolves({});
}

function savedMetricAlarm() {
  return cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input;
}

describe('saves of an alarm', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  describe('on a metric', () => {
    const settings: MetricAlarmSettings = {
      ...SHARED_SETTINGS,
      namespace: 'Orders',
      metricName: 'Latency',
      dimensions: [],
      statistic: 'p90',
      period: 60,
    };

    it('should keep the settings that Playground has no field for', async () => {
      // Arrange
      storeMetricAlarm({
        ...EVALUATION,
        Namespace: 'Orders',
        MetricName: 'Latency',
        ExtendedStatistic: 'p90',
        Period: 60,
        Unit: 'Seconds',
        EvaluateLowSampleCountPercentile: 'ignore',
        ActionConfiguration: ACTION_CONFIGURATION,
      });

      // Act
      await service.updateAlarm(ALARM_NAME, { ...settings, threshold: 20 }, settings);

      // Assert
      expect(savedMetricAlarm()).toMatchObject({
        Threshold: 20,
        Unit: 'Seconds',
        EvaluateLowSampleCountPercentile: 'ignore',
        ActionConfiguration: ACTION_CONFIGURATION,
      });
    });

    it('should keep a statistic that Playground does not offer', async () => {
      // Arrange
      storeMetricAlarm({
        ...EVALUATION,
        Namespace: 'Orders',
        MetricName: 'Latency',
        ExtendedStatistic: 'tm99',
        Period: 60,
      });
      const loaded = { ...settings, statistic: 'tm99' };

      // Act
      await service.updateAlarm(ALARM_NAME, { ...loaded, threshold: 20 }, loaded);

      // Assert
      expect(savedMetricAlarm()).toMatchObject({ ExtendedStatistic: 'tm99', Threshold: 20 });
      expect(savedMetricAlarm()?.Statistic).toBeUndefined();
    });

    it('should drop the setting for percentiles together with the percentile', async () => {
      // Arrange
      storeMetricAlarm({
        ...EVALUATION,
        Namespace: 'Orders',
        MetricName: 'Latency',
        ExtendedStatistic: 'p90',
        Period: 60,
        EvaluateLowSampleCountPercentile: 'ignore',
      });

      // Act
      await service.updateAlarm(ALARM_NAME, { ...settings, statistic: 'Sum' }, settings);

      // Assert
      expect(savedMetricAlarm()).toMatchObject({ Statistic: 'Sum' });
      expect(savedMetricAlarm()?.EvaluateLowSampleCountPercentile).toBeUndefined();
    });
  });

  describe('on metric math', () => {
    const MATH_QUERIES = [
      {
        Id: 'm1',
        Label: 'Errors of the shop',
        AccountId: '111122223333',
        ReturnData: false,
        MetricStat: {
          Metric: { Namespace: 'Orders', MetricName: 'Errors', Dimensions: [] },
          Period: 60,
          Stat: 'Sum',
          Unit: 'Count' as const,
        },
      },
      {
        Id: 'm2',
        Label: undefined,
        AccountId: undefined,
        ReturnData: false,
        MetricStat: {
          Metric: { Namespace: 'Orders', MetricName: 'Requests', Dimensions: [] },
          Period: 300,
          Stat: 'Sum',
          Unit: undefined,
        },
      },
      { Id: 'rate', Label: 'Rate', AccountId: undefined, ReturnData: true, Expression: 'm1/m2' },
    ];
    const settings: MetricAlarmSettings = {
      ...SHARED_SETTINGS,
      namespace: 'Orders',
      metricName: 'Errors',
      dimensions: [],
      statistic: 'Sum',
      period: 60,
      math: {
        expression: 'm1/m2',
        label: 'Rate',
        metrics: [
          {
            id: 'm1',
            namespace: 'Orders',
            metricName: 'Errors',
            dimensions: [],
            statistic: 'Sum',
          },
          {
            id: 'm2',
            namespace: 'Orders',
            metricName: 'Requests',
            dimensions: [],
            statistic: 'Sum',
          },
        ],
      },
    };

    it('should keep the unit, period, account, label and ID of each query', async () => {
      // Arrange
      storeMetricAlarm({ ...EVALUATION, Metrics: MATH_QUERIES });

      // Act
      await service.updateAlarm(ALARM_NAME, { ...settings, threshold: 20 }, settings);

      // Assert
      expect(savedMetricAlarm()).toMatchObject({ Threshold: 20, Metrics: MATH_QUERIES });
    });

    it('should change the period only of the queries that share the one of the alarm', async () => {
      // Arrange
      storeMetricAlarm({ ...EVALUATION, Metrics: MATH_QUERIES });

      // Act
      await service.updateAlarm(ALARM_NAME, { ...settings, period: 120 }, settings);

      // Assert
      expect(savedMetricAlarm()?.Metrics?.map((query) => query.MetricStat?.Period)).toEqual([
        120,
        300,
        undefined,
      ]);
    });
  });

  describe('on a Metrics Insights query', () => {
    const QUERY = 'SELECT AVG(Latency) FROM "Orders"';
    const settings: QueryAlarmSettings = { ...SHARED_SETTINGS, query: QUERY, period: 60 };
    const stored: MetricAlarm = {
      ...EVALUATION,
      ActionConfiguration: ACTION_CONFIGURATION,
      Metrics: [{ Id: 'latency', AccountId: '111122223333', Expression: QUERY, Period: 60 }],
    };

    it('should keep a change made elsewhere and the settings without a field', async () => {
      // Arrange
      storeMetricAlarm({ ...stored, AlarmDescription: 'Set elsewhere', OKActions: [ADDED_TOPIC] });

      // Act
      await service.updateQueryAlarm(
        ALARM_NAME,
        { ...settings, threshold: 20, okActions: [TOPIC] },
        settings,
      );

      // Assert
      expect(savedMetricAlarm()).toMatchObject({
        AlarmDescription: 'Set elsewhere',
        Threshold: 20,
        OKActions: [ADDED_TOPIC, TOPIC],
        ActionConfiguration: ACTION_CONFIGURATION,
        Metrics: [{ Id: 'latency', AccountId: '111122223333', Expression: QUERY, Period: 60 }],
      });
    });

    it('should refuse another metric when the query was changed elsewhere', async () => {
      // Arrange
      storeMetricAlarm({ ...stored, Metrics: [{ Id: 'latency', Expression: `${QUERY} LIMIT 5` }] });
      const edited: MetricAlarmSettings = {
        ...SHARED_SETTINGS,
        namespace: 'Orders',
        metricName: 'Latency',
        dimensions: [],
        statistic: 'Average',
        period: 60,
      };

      // Act
      const save = service.updateAlarm(ALARM_NAME, edited, settings);

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
      expect(savedMetricAlarm()).toBeUndefined();
    });

    it('should turn into an alarm on a metric and keep what was changed elsewhere', async () => {
      // Arrange
      storeMetricAlarm({ ...stored, AlarmDescription: 'Set elsewhere' });
      const edited: MetricAlarmSettings = {
        ...SHARED_SETTINGS,
        namespace: 'Orders',
        metricName: 'Latency',
        dimensions: [],
        statistic: 'Average',
        period: 60,
      };

      // Act
      await service.updateAlarm(ALARM_NAME, edited, settings);

      // Assert
      expect(savedMetricAlarm()).toMatchObject({
        AlarmDescription: 'Set elsewhere',
        MetricName: 'Latency',
        Statistic: 'Average',
        ActionConfiguration: ACTION_CONFIGURATION,
      });
      expect(savedMetricAlarm()?.Metrics).toBeUndefined();
    });

    it('should refuse another threshold when the condition was changed elsewhere', async () => {
      storeMetricAlarm({ ...stored, ComparisonOperator: 'LessThanThreshold' });

      const save = service.updateQueryAlarm(ALARM_NAME, { ...settings, threshold: 20 }, settings);

      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
      expect(savedMetricAlarm()).toBeUndefined();
    });

    it('should refuse another warm-up period when the warm-up was changed elsewhere', async () => {
      storeMetricAlarm(stored);
      const loaded = { ...settings, warmUp: { minutes: 30, waitForFullPeriod: false } };

      const save = service.updateQueryAlarm(
        ALARM_NAME,
        { ...loaded, warmUp: { ...loaded.warmUp, minutes: 60 } },
        loaded,
      );

      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
      expect(savedMetricAlarm()).toBeUndefined();
    });

    it('should save nothing when the alarm watches a metric by now', async () => {
      // Arrange
      storeMetricAlarm({
        ...EVALUATION,
        Namespace: 'Orders',
        MetricName: 'Latency',
        Statistic: 'Average',
        Period: 60,
      });

      // Act
      const save = service.updateQueryAlarm(ALARM_NAME, { ...settings, threshold: 20 }, settings);

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
      expect(savedMetricAlarm()).toBeUndefined();
    });
  });

  describe('on a composite rule', () => {
    const settings: CompositeAlarmSettings = {
      alarmRule: 'ALARM("a")',
      actionsSuppressor: 'deploying',
      actionsSuppressorWaitPeriod: 120,
      actionsSuppressorExtensionPeriod: 60,
      ...NO_ACTIONS,
    };
    const stored: CompositeAlarm = {
      AlarmName: ALARM_NAME,
      AlarmRule: 'ALARM("a")',
      ActionsEnabled: true,
      ActionsSuppressor: 'deploying',
      ActionsSuppressorWaitPeriod: 120,
      ActionsSuppressorExtensionPeriod: 60,
      ActionConfiguration: ACTION_CONFIGURATION,
    };

    function storeCompositeAlarm(changes: Partial<CompositeAlarm>): void {
      cloudwatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ CompositeAlarms: [{ ...stored, ...changes }] });
      cloudwatchMock.on(PutCompositeAlarmCommand).resolves({});
    }

    it('should keep a change made elsewhere and the settings without a field', async () => {
      // Arrange
      storeCompositeAlarm({
        AlarmRule: 'ALARM("a") OR ALARM("b")',
        AlarmActions: [ADDED_TOPIC],
      });

      // Act
      await service.updateCompositeAlarm(
        ALARM_NAME,
        { ...settings, description: 'Mine', actionsSuppressorExtensionPeriod: 90 },
        settings,
      );

      // Assert
      expect(cloudwatchMock.commandCalls(PutCompositeAlarmCommand)[0]?.args[0].input).toMatchObject(
        {
          AlarmDescription: 'Mine',
          AlarmRule: 'ALARM("a") OR ALARM("b")',
          AlarmActions: [ADDED_TOPIC],
          ActionsSuppressorWaitPeriod: 120,
          ActionsSuppressorExtensionPeriod: 90,
          ActionConfiguration: ACTION_CONFIGURATION,
        },
      );
    });

    const NO_SUPPRESSOR = {
      ActionsSuppressor: undefined,
      ActionsSuppressorWaitPeriod: undefined,
      ActionsSuppressorExtensionPeriod: undefined,
    };

    it.each([
      ['a period', { actionsSuppressorWaitPeriod: 30 }, 'its suppressor is gone', NO_SUPPRESSOR],
      ['the suppressor', { actionsSuppressor: 'paused' }, 'it is gone', NO_SUPPRESSOR],
      [
        'the suppressor',
        { actionsSuppressor: 'paused' },
        'a period is another one',
        { ActionsSuppressorWaitPeriod: 300 },
      ],
    ])('should save nothing when the user changed %s and %s', async (_field, edit, _case, now) => {
      // Arrange
      storeCompositeAlarm(now);

      // Act
      const save = service.updateCompositeAlarm(ALARM_NAME, { ...settings, ...edit }, settings);

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
      expect(cloudwatchMock.commandCalls(PutCompositeAlarmCommand)).toHaveLength(0);
    });

    it('should save another suppressor with both periods once the page shows none', async () => {
      // Arrange
      storeCompositeAlarm(NO_SUPPRESSOR);
      const loaded: CompositeAlarmSettings = { alarmRule: 'ALARM("a")', ...NO_ACTIONS };

      // Act
      await service.updateCompositeAlarm(
        ALARM_NAME,
        { ...settings, actionsSuppressor: 'paused' },
        loaded,
      );

      // Assert
      expect(cloudwatchMock.commandCalls(PutCompositeAlarmCommand)[0]?.args[0].input).toMatchObject(
        {
          ActionsSuppressor: 'paused',
          ActionsSuppressorWaitPeriod: 120,
          ActionsSuppressorExtensionPeriod: 60,
        },
      );
    });

    it('should refuse another action in the place of one that was replaced elsewhere', async () => {
      // Arrange
      storeCompositeAlarm({ AlarmActions: [ADDED_TOPIC] });
      const loaded = { ...settings, alarmActions: [`${TOPIC}-old`] };

      // Act
      const save = service.updateCompositeAlarm(
        ALARM_NAME,
        { ...loaded, alarmActions: [TOPIC] },
        loaded,
      );

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
    });
  });

  describe('on a log query', () => {
    const settings: LogAlarmSettings = {
      queryString: 'fields @message',
      logGroupNames: ['/orders', '/old'],
      role: { roleArn: ROLE_ARN },
      scheduleExpression: 'rate(5 minutes)',
      startTimeOffset: 300,
      endTimeOffset: 0,
      aggregationExpression: 'count(*)',
      queryResultsToEvaluate: 3,
      queryResultsToAlarm: 2,
      threshold: 5,
      comparisonOperator: 'GreaterThanThreshold',
      treatMissingData: 'missing',
      ...NO_ACTIONS,
    };
    const KEPT_FIELDS = {
      ActionLogLineCount: 5,
      ActionLogLineRoleArn: ROLE_ARN,
      WarmUpConfiguration: { WarmUpPeriodDurationInMinutes: 5 },
      ActionConfiguration: ACTION_CONFIGURATION,
    };
    const stored = {
      AlarmName: ALARM_NAME,
      ActionsEnabled: true,
      ScheduledQueryConfiguration: {
        QueryString: 'fields @message',
        LogGroupIdentifiers: ['/orders', '/old'],
        ScheduledQueryRoleARN: ROLE_ARN,
        ScheduleConfiguration: { ScheduleExpression: 'rate(5 minutes)', StartTimeOffset: 300 },
        AggregationExpression: 'count(*)',
        Tags: [{ Key: 'team', Value: 'orders' }],
      },
      QueryResultsToEvaluate: 3,
      QueryResultsToAlarm: 2,
      Threshold: 5,
      ComparisonOperator: 'GreaterThanThreshold',
      TreatMissingData: 'missing',
      ...KEPT_FIELDS,
    } satisfies LogAlarm;

    it('should keep a change made elsewhere and the settings without a field', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        LogAlarms: [
          {
            ...stored,
            AlarmActions: [ADDED_TOPIC],
            ScheduledQueryConfiguration: {
              ...stored.ScheduledQueryConfiguration,
              LogGroupIdentifiers: ['/orders', '/old', '/elsewhere'],
            },
          },
        ],
      });
      cloudwatchMock.on(PutLogAlarmCommand).resolves({});

      // Act
      await service.updateLogAlarm(
        ALARM_NAME,
        { ...settings, startTimeOffset: 600, logGroupNames: ['/orders', '/mine'] },
        settings,
      );

      // Assert
      expect(cloudwatchMock.commandCalls(PutLogAlarmCommand)[0]?.args[0].input).toMatchObject({
        ...KEPT_FIELDS,
        AlarmActions: [ADDED_TOPIC],
        ScheduledQueryConfiguration: {
          LogGroupIdentifiers: ['/orders', '/elsewhere', '/mine'],
          ScheduleConfiguration: { StartTimeOffset: 600 },
          Tags: [{ Key: 'team', Value: 'orders' }],
        },
      });
    });

    it.each([
      {
        name: 'threshold',
        elsewhere: { ComparisonOperator: 'LessThanThreshold' as const },
        edit: { threshold: 9 },
      },
      {
        name: 'number of results',
        elsewhere: { QueryResultsToEvaluate: 5 },
        edit: { queryResultsToAlarm: 1 },
      },
      {
        name: 'time range',
        elsewhere: { Threshold: 50 },
        edit: { startTimeOffset: 600 },
      },
    ])(
      'should refuse another $name when the rest of the condition was changed elsewhere',
      async ({ elsewhere, edit }) => {
        cloudwatchMock
          .on(DescribeAlarmsCommand)
          .resolves({ LogAlarms: [{ ...stored, ...elsewhere }] });

        const save = service.updateLogAlarm(ALARM_NAME, { ...settings, ...edit }, settings);

        await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
        expect(cloudwatchMock.commandCalls(PutLogAlarmCommand)).toHaveLength(0);
      },
    );

    it('should save nothing when the changed results no longer fit together', async () => {
      // Arrange
      cloudwatchMock.on(DescribeAlarmsCommand).resolves({
        LogAlarms: [{ ...stored, QueryResultsToEvaluate: 5, QueryResultsToAlarm: 5 }],
      });

      // Act
      const save = service.updateLogAlarm(
        ALARM_NAME,
        { ...settings, queryResultsToEvaluate: 2 },
        settings,
      );

      // Assert
      await expect(save).rejects.toMatchObject(CHANGED_SINCE_OPENED);
      expect(cloudwatchMock.commandCalls(PutLogAlarmCommand)).toHaveLength(0);
    });
  });
});
