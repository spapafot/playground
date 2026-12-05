import { describe, expect, it } from 'vitest';

import { latencyMetric, TOPIC_ARN } from '../../cloudwatch-test-data';
import {
  createInitialValues,
  isStepValid,
  MAX_TOPICS_PER_STATE,
  STEP_INDEX,
  toCreateInput,
  validateActionsStep,
  validateMetricStep,
  type AlarmWizardValues,
} from './create-alarm-model';

function completeValues(changes: Partial<AlarmWizardValues> = {}): AlarmWizardValues {
  return {
    ...createInitialValues(),
    metric: latencyMetric,
    thresholdText: '10',
    name: ' orders-latency ',
    ...changes,
  };
}

describe('create alarm model', () => {
  it('should require a metric, a statistic, a numeric threshold and sensible datapoints', () => {
    expect(validateMetricStep(createInitialValues())).toEqual({
      metric: 'Select a metric.',
      threshold: 'Must be a number.',
    });
    expect(
      validateMetricStep(
        completeValues({
          statistic: 'Avg',
          datapointsToAlarmText: '3',
          evaluationPeriodsText: '2',
        }),
      ),
    ).toEqual({
      statistic: 'Enter a statistic such as Average, Sum or p90.',
      datapoints: 'Datapoints to alarm must be less than or equal to the evaluation period.',
    });
    expect(isStepValid(STEP_INDEX.metric, completeValues({ statistic: 'p99.9' }))).toBe(true);
  });

  it('should require a topic on every notification', () => {
    const values = completeValues({
      notifications: [
        { state: 'ALARM', topicArn: TOPIC_ARN },
        { state: 'OK', topicArn: null },
      ],
    });

    expect(validateActionsStep(values)).toEqual([null, 'Select an SNS topic.']);
  });

  it('should reject a sixth different topic for one state but allow repeats and other states', () => {
    // Arrange
    const topicArns = Array.from(
      { length: MAX_TOPICS_PER_STATE + 1 },
      (_unused, index) => `${TOPIC_ARN}-${index}`,
    );
    const values = completeValues({
      notifications: [
        ...topicArns.map((topicArn) => ({ state: 'ALARM' as const, topicArn })),
        { state: 'ALARM', topicArn: topicArns[0] ?? null },
        { state: 'OK', topicArn: topicArns[5] ?? null },
      ],
    });

    // Act
    const errors = validateActionsStep(values);

    // Assert
    expect(errors).toEqual([
      null,
      null,
      null,
      null,
      null,
      'An alarm can notify at most 5 topics for each state.',
      null,
      null,
    ]);
    expect(isStepValid(STEP_INDEX.actions, values)).toBe(false);
  });

  it('should group the notification topics by state, once each', () => {
    // Arrange
    const values = completeValues({
      statistic: 'p90',
      period: 60,
      comparisonOperator: 'LessThanThreshold',
      thresholdText: '-1.5',
      datapointsToAlarmText: '2',
      evaluationPeriodsText: '3',
      treatMissingData: 'breaching',
      description: '  ',
      notifications: [
        { state: 'ALARM', topicArn: TOPIC_ARN },
        { state: 'ALARM', topicArn: TOPIC_ARN },
        { state: 'OK', topicArn: TOPIC_ARN },
      ],
    });

    // Act
    const input = toCreateInput(values);

    // Assert
    expect(input).toEqual({
      name: 'orders-latency',
      description: undefined,
      namespace: latencyMetric.namespace,
      metricName: 'Latency',
      dimensions: latencyMetric.dimensions,
      statistic: 'p90',
      period: 60,
      evaluationPeriods: 3,
      datapointsToAlarm: 2,
      threshold: -1.5,
      comparisonOperator: 'LessThanThreshold',
      treatMissingData: 'breaching',
      alarmActions: [TOPIC_ARN],
      okActions: [TOPIC_ARN],
      insufficientDataActions: [],
    });
  });
});
