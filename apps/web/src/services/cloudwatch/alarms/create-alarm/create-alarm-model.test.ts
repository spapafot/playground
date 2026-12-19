import { describe, expect, it } from 'vitest';

import { createAlarm, latencyMetric, TOPIC_ARN } from '../../cloudwatch-test-data';
import {
  createActionDraft,
  MAX_ACTIONS_PER_STATE,
  type AlarmActionDraft,
} from '../actions/alarm-actions-model';
import {
  createInitialValues,
  isStepValid,
  STEP_INDEX,
  toAlarmSettings,
  toCreateInput,
  validateActionsStep,
  validateDetailsStep,
  validateMetricStep,
  valuesFromAlarm,
  type AlarmWizardValues,
} from './create-alarm-model';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:on-alarm';
const INCIDENT_PLAN_ARN = 'arn:aws:ssm-incidents::000000000000:response-plan/outage';

function completeValues(changes: Partial<AlarmWizardValues> = {}): AlarmWizardValues {
  return {
    ...createInitialValues(),
    metric: latencyMetric,
    thresholdText: '10',
    name: ' orders-latency ',
    ...changes,
  };
}

function topicAction(state: AlarmActionDraft['state'], target: string): AlarmActionDraft {
  return { ...createActionDraft('notification'), state, target };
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

  it('should require a target on every action that needs one', () => {
    const values = completeValues({
      actions: [
        topicAction('ALARM', TOPIC_ARN),
        topicAction('OK', ''),
        createActionDraft('lambda'),
        createActionDraft('autoScaling'),
        createActionDraft('opsItem'),
      ],
    });

    expect(validateActionsStep(values)).toEqual([
      null,
      'Select an SNS topic.',
      'Choose a Lambda function.',
      'Select a scaling policy.',
      null,
    ]);
  });

  it('should refuse EC2 actions unless the metric has an InstanceId dimension', () => {
    const ec2Action = createActionDraft('ec2');
    const instanceMetric = {
      namespace: 'AWS/EC2',
      metricName: 'CPUUtilization',
      dimensions: [{ name: 'InstanceId', value: 'i-0123456789abcdef0' }],
    };

    expect(validateActionsStep(completeValues({ actions: [ec2Action] }))).toEqual([
      'EC2 actions need a metric with an InstanceId dimension.',
    ]);
    expect(
      validateActionsStep(completeValues({ metric: instanceMetric, actions: [ec2Action] })),
    ).toEqual([null]);
  });

  it('should reject a sixth different action for one state but allow repeats and other states', () => {
    // Arrange
    const topicArns = Array.from(
      { length: MAX_ACTIONS_PER_STATE + 1 },
      (_unused, index) => `${TOPIC_ARN}-${index}`,
    );
    const values = completeValues({
      actions: [
        ...topicArns.map((topicArn) => topicAction('ALARM', topicArn)),
        topicAction('ALARM', topicArns[0] ?? ''),
        topicAction('OK', topicArns[5] ?? ''),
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
      'An alarm can have at most 5 actions for each state.',
      null,
      null,
    ]);
    expect(isStepValid(STEP_INDEX.actions, values)).toBe(false);
  });

  it('should build each action ARN, grouped by state once each, with the tags', () => {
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
      actions: [
        topicAction('ALARM', TOPIC_ARN),
        topicAction('ALARM', TOPIC_ARN),
        { ...createActionDraft('lambda'), state: 'OK', target: 'on-alarm' },
        {
          ...createActionDraft('opsItem'),
          opsItemSeverity: '1',
          opsItemCategory: 'Performance',
        },
        { ...createActionDraft('ec2'), state: 'INSUFFICIENT_DATA', ec2Action: 'reboot' },
      ],
      tags: [{ key: ' team ', value: 'orders' }],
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
      alarmActions: [
        TOPIC_ARN,
        'arn:aws:ssm:us-east-1:000000000000:opsitem:1#CATEGORY=Performance',
      ],
      okActions: [FUNCTION_ARN],
      insufficientDataActions: ['arn:aws:automate:us-east-1:ec2:reboot'],
      tags: { team: 'orders' },
    });
  });

  it('should show a taken name and tag errors on the details step', () => {
    const values = completeValues({ tags: [{ key: 'aws:team', value: '' }] });

    expect(validateDetailsStep(values, { takenNames: new Set(['orders-latency']) })).toEqual({
      name: 'An alarm named orders-latency already exists. Enter another name.',
      tags: ['Tag keys can\'t start with "aws:".'],
    });
  });

  it('should load an alarm for editing and put back the actions it cannot edit', () => {
    // Arrange
    const alarm = createAlarm('orders-latency', {
      description: 'Slow orders',
      statistic: 'p90',
      threshold: 25,
      datapointsToAlarm: 2,
      evaluationPeriods: 3,
      alarmActions: [TOPIC_ARN, INCIDENT_PLAN_ARN],
      okActions: ['arn:aws:ssm:us-east-1:000000000000:opsitem:3'],
    });

    // Act
    const values = valuesFromAlarm(alarm);
    const settings = toAlarmSettings(values);

    // Assert
    expect(values).toMatchObject({
      name: 'orders-latency',
      thresholdText: '25',
      datapointsToAlarmText: '2',
      evaluationPeriodsText: '3',
      keptActions: [{ state: 'ALARM', arn: INCIDENT_PLAN_ARN }],
    });
    expect(values.actions.map((action) => action.kind)).toEqual(['notification', 'opsItem']);
    expect(settings).toMatchObject({
      description: 'Slow orders',
      statistic: 'p90',
      alarmActions: [INCIDENT_PLAN_ARN, TOPIC_ARN],
      okActions: ['arn:aws:ssm:us-east-1:000000000000:opsitem:3'],
    });
    expect(settings).not.toHaveProperty('tags');
  });

  describe('anomaly detection', () => {
    it('should need a band width greater than 0 instead of a threshold', () => {
      const anomaly = completeValues({ thresholdType: 'anomaly', thresholdText: '' });

      expect(validateMetricStep(anomaly)).toEqual({});
      expect(validateMetricStep({ ...anomaly, bandWidthText: '0' })).toEqual({
        bandWidth: 'Enter a number greater than 0.',
      });
      expect(validateMetricStep({ ...anomaly, bandWidthText: 'wide' }).bandWidth).toBeDefined();
    });

    it('should send the band operator and width without a threshold', () => {
      const values = completeValues({
        thresholdType: 'anomaly',
        anomalyOperator: 'GreaterThanUpperThreshold',
        bandWidthText: ' 1.5 ',
      });

      const settings = toAlarmSettings(values);

      expect(settings).toMatchObject({
        comparisonOperator: 'GreaterThanUpperThreshold',
        anomalyBandWidth: 1.5,
      });
      expect(settings).not.toHaveProperty('threshold');
    });

    it('should load an anomaly detection alarm with its band', () => {
      const alarm = createAlarm('orders-latency', {
        threshold: null,
        comparisonOperator: 'LessThanLowerThreshold',
        anomalyBandWidth: 3,
      });

      const values = valuesFromAlarm(alarm);

      expect(values).toMatchObject({
        thresholdType: 'anomaly',
        anomalyOperator: 'LessThanLowerThreshold',
        bandWidthText: '3',
        metric: { metricName: 'Latency' },
      });
    });
  });
});
