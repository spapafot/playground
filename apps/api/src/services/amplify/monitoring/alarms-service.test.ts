import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  DescribeAlarmsCommand,
  PutMetricAlarmCommand,
  type MetricAlarm,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  GetTopicAttributesCommand,
  ListTopicsCommand,
  NotFoundException,
  SNSClient,
  SubscribeCommand,
} from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { alarmTopicName, type AlarmTopicDto, type AmplifyAlarmDto } from './alarms-service.js';
import { createMonitoringRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:ops';
const cloudwatchMock = mockClient(CloudWatchClient);
const snsMock = mockClient(SNSClient);

interface Body {
  alarm?: AmplifyAlarmDto;
  alarms?: AmplifyAlarmDto[];
  topics?: AlarmTopicDto[];
  error?: { code: string; message: string };
}

function call(path: string, method = 'GET', body?: unknown) {
  return callRoute<Body>(
    createTestApp(createMonitoringRoutes),
    `/apps/${APP_ID}${path}`,
    method,
    body,
  );
}

function appAlarm(name: string, appId = APP_ID): MetricAlarm {
  return {
    AlarmName: name,
    AlarmArn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${name}`,
    StateValue: 'INSUFFICIENT_DATA',
    StateUpdatedTimestamp: new Date('2026-12-09T10:00:00Z'),
    Namespace: 'AWS/AmplifyHosting',
    MetricName: 'Requests',
    Dimensions: [{ Name: 'App', Value: appId }],
    Statistic: 'Sum',
    ComparisonOperator: 'GreaterThanOrEqualToThreshold',
    Threshold: 1,
    EvaluationPeriods: 1,
    Period: 60,
    AlarmActions: [TOPIC_ARN],
  };
}

const NEW_ALARM = {
  alarmName: 'High requests',
  metricName: 'Latency',
  comparisonOperator: 'GreaterThanThreshold',
  threshold: 2.5,
  evaluationPeriods: 3,
  period: 300,
  notification: { type: 'NEW', emails: ['ops@example.com', 'dev@example.com'] },
};

beforeEach(() => {
  cloudwatchMock.reset();
  snsMock.reset();
  snsMock.on(ListTopicsCommand).resolves({ Topics: [] });
});

describe('Amplify alarm routes', () => {
  it('should list only the alarms on this app AWS/AmplifyHosting metrics', async () => {
    // Arrange
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({
      MetricAlarms: [
        appAlarm('mine'),
        appAlarm('other app', 'dother'),
        { ...appAlarm('other namespace'), Namespace: 'AWS/Lambda' },
      ],
    });

    // Act
    const { status, body } = await call('/alarms');

    // Assert
    expect(status).toBe(200);
    expect(body?.alarms).toEqual([
      {
        alarmName: 'mine',
        alarmArn: 'arn:aws:cloudwatch:us-east-1:000000000000:alarm:mine',
        state: 'INSUFFICIENT_DATA',
        stateUpdatedTimestamp: '2026-12-09T10:00:00.000Z',
        metricName: 'Requests',
        statistic: 'Sum',
        comparisonOperator: 'GreaterThanOrEqualToThreshold',
        threshold: 1,
        evaluationPeriods: 1,
        period: 60,
        alarmActions: [TOPIC_ARN],
      },
    ]);
  });

  it('should create a topic with the emails and an averaged Latency alarm on it', async () => {
    // Arrange
    const topicName = alarmTopicName(APP_ID, 'High requests');
    const topicArn = `arn:aws:sns:us-east-1:000000000000:${topicName}`;
    cloudwatchMock
      .on(DescribeAlarmsCommand)
      .resolvesOnce({ MetricAlarms: [] })
      .resolves({ MetricAlarms: [appAlarm('High requests')] });
    cloudwatchMock.on(PutMetricAlarmCommand).resolves({});
    snsMock.on(CreateTopicCommand).resolves({ TopicArn: topicArn });
    snsMock.on(SubscribeCommand).resolves({});

    // Act
    const { status, body } = await call('/alarms', 'POST', NEW_ALARM);

    // Assert
    expect(status).toBe(201);
    expect(body?.alarm?.alarmName).toBe('High requests');
    expect(snsMock.commandCalls(CreateTopicCommand)[0]?.args[0].input).toEqual({
      Name: `amplify-${APP_ID}-alarm-High-requests`,
    });
    expect(snsMock.commandCalls(SubscribeCommand).map((c) => c.args[0].input.Endpoint)).toEqual([
      'ops@example.com',
      'dev@example.com',
    ]);
    expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toEqual({
      AlarmName: 'High requests',
      Namespace: 'AWS/AmplifyHosting',
      MetricName: 'Latency',
      Dimensions: [{ Name: 'App', Value: APP_ID }],
      Statistic: 'Average',
      Period: 300,
      EvaluationPeriods: 3,
      Threshold: 2.5,
      ComparisonOperator: 'GreaterThanThreshold',
      AlarmActions: [topicArn],
    });
  });

  it('should refuse a taken alarm name before it overwrites the alarm', async () => {
    cloudwatchMock
      .on(DescribeAlarmsCommand)
      .resolves({ MetricAlarms: [appAlarm('High requests')] });

    const { status } = await call('/alarms', 'POST', NEW_ALARM);

    expect(status).toBe(409);
    expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)).toHaveLength(0);
    expect(snsMock.commandCalls(CreateTopicCommand)).toHaveLength(0);
  });

  it('should delete the new topic when the alarm cannot be created', async () => {
    // Arrange
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
    cloudwatchMock.on(PutMetricAlarmCommand).rejects(
      Object.assign(new Error('Invalid threshold'), {
        name: 'ValidationError',
        $metadata: { httpStatusCode: 400 },
      }),
    );
    snsMock.on(CreateTopicCommand).resolves({ TopicArn: TOPIC_ARN });
    snsMock.on(SubscribeCommand).resolves({});
    snsMock.on(DeleteTopicCommand).resolves({});

    // Act
    const { status } = await call('/alarms', 'POST', NEW_ALARM);

    // Assert
    expect(status).toBe(400);
    expect(snsMock.commandCalls(DeleteTopicCommand)[0]?.args[0].input).toEqual({
      TopicArn: TOPIC_ARN,
    });
  });

  it('should keep the topic of an earlier alarm of the same name when the alarm fails', async () => {
    // Arrange
    const topicName = alarmTopicName(APP_ID, 'High requests');
    const earlierArn = `arn:aws:sns:us-east-1:000000000000:${topicName}`;
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
    cloudwatchMock.on(PutMetricAlarmCommand).rejects(new Error('Invalid threshold'));
    snsMock.on(ListTopicsCommand).resolves({ Topics: [{ TopicArn: earlierArn }] });
    // As SNS does, which answers an existing topic of the same name
    snsMock.on(CreateTopicCommand).callsFake(({ Name }: { Name: string }) => ({
      TopicArn: `arn:aws:sns:us-east-1:000000000000:${Name}`,
    }));
    snsMock.on(SubscribeCommand).resolves({});
    snsMock.on(DeleteTopicCommand).resolves({});

    // Act
    const { status } = await call('/alarms', 'POST', NEW_ALARM);

    // Assert
    expect(status).toBe(500);
    const newArn = `${earlierArn}-2`;
    expect(snsMock.commandCalls(SubscribeCommand)[0]?.args[0].input.TopicArn).toBe(newArn);
    expect(snsMock.commandCalls(DeleteTopicCommand).map((c) => c.args[0].input.TopicArn)).toEqual([
      newArn,
    ]);
  });

  it('should delete the new topic when an email cannot be subscribed', async () => {
    // Arrange
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
    snsMock.on(CreateTopicCommand).resolves({ TopicArn: TOPIC_ARN });
    snsMock.on(SubscribeCommand).resolvesOnce({}).rejects(new Error('Invalid email address'));
    snsMock.on(DeleteTopicCommand).resolves({});

    // Act
    const { status } = await call('/alarms', 'POST', NEW_ALARM);

    // Assert
    expect(status).toBe(500);
    expect(snsMock.commandCalls(DeleteTopicCommand)).toHaveLength(1);
    expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)).toHaveLength(0);
  });

  it('should answer 404 for an existing topic that does not exist', async () => {
    // Arrange
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
    snsMock.on(GetTopicAttributesCommand).rejects(
      new NotFoundException({
        message: 'Topic does not exist',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    // Act
    const { status } = await call('/alarms', 'POST', {
      ...NEW_ALARM,
      notification: { type: 'EXISTING', topicArn: TOPIC_ARN },
    });

    // Assert
    expect(status).toBe(404);
    expect(cloudwatchMock.commandCalls(PutMetricAlarmCommand)).toHaveLength(0);
  });

  it('should refuse a period the dialog does not offer and an empty email list', async () => {
    const period = await call('/alarms', 'POST', { ...NEW_ALARM, period: 120 });
    const emails = await call('/alarms', 'POST', {
      ...NEW_ALARM,
      notification: { type: 'NEW', emails: [] },
    });

    expect(period.status).toBe(400);
    expect(emails.status).toBe(400);
  });

  it('should delete the app alarms named', async () => {
    cloudwatchMock
      .on(DescribeAlarmsCommand)
      .resolves({ MetricAlarms: [appAlarm('a'), appAlarm('b')] });
    cloudwatchMock.on(DeleteAlarmsCommand).resolves({});

    const { status } = await call('/alarms', 'DELETE', { alarmNames: ['a', 'b'] });

    expect(status).toBe(204);
    expect(cloudwatchMock.commandCalls(DeleteAlarmsCommand)[0]?.args[0].input).toEqual({
      AlarmNames: ['a', 'b'],
    });
  });

  it('should delete an alarm whose name starts with a space by its exact name', async () => {
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [appAlarm(' a')] });
    cloudwatchMock.on(DeleteAlarmsCommand).resolves({});

    const { status } = await call('/alarms', 'DELETE', { alarmNames: [' a'] });

    expect(status).toBe(204);
    expect(cloudwatchMock.commandCalls(DeleteAlarmsCommand)[0]?.args[0].input).toEqual({
      AlarmNames: [' a'],
    });
  });

  it('should refuse to delete an alarm of another app', async () => {
    cloudwatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [appAlarm('x', 'dother')] });

    const { status } = await call('/alarms', 'DELETE', { alarmNames: ['x'] });

    expect(status).toBe(404);
    expect(cloudwatchMock.commandCalls(DeleteAlarmsCommand)).toHaveLength(0);
  });

  it('should list the SNS topics by name', async () => {
    snsMock.on(ListTopicsCommand).resolves({
      Topics: [{ TopicArn: TOPIC_ARN }, { TopicArn: 'arn:aws:sns:us-east-1:000000000000:alerts' }],
    });

    const { body } = await call('/alarm-topics');

    expect(body?.topics).toEqual([
      { topicArn: 'arn:aws:sns:us-east-1:000000000000:alerts', name: 'alerts' },
      { topicArn: TOPIC_ARN, name: 'ops' },
    ]);
  });
});
