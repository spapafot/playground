import {
  AutoScalingClient,
  DeletePolicyCommand,
  DescribePoliciesCommand,
  DescribeScheduledActionsCommand,
  ExecutePolicyCommand,
  PutScalingPolicyCommand,
  PutScheduledUpdateGroupActionCommand,
  type ScalingPolicy,
} from '@aws-sdk/client-auto-scaling';
import {
  CloudWatchClient,
  DescribeAlarmsCommand,
  type MetricAlarm,
  PutMetricAlarmCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createScalingRoutes } from './scaling-routes.js';

const GROUP_NAME = 'web';
const POLICY_ARN = 'arn:aws:autoscaling:us-east-1:000000000000:scalingPolicy:1:policyName/add-one';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:ops';

const SIMPLE_POLICY: ScalingPolicy = {
  AutoScalingGroupName: GROUP_NAME,
  PolicyName: 'add-one',
  PolicyARN: POLICY_ARN,
  PolicyType: 'SimpleScaling',
  AdjustmentType: 'ChangeInCapacity',
  ScalingAdjustment: 1,
  Cooldown: 60,
  Enabled: true,
  Alarms: [],
};
const SIMPLE_POLICY_BODY = {
  policyType: 'SimpleScaling',
  policyName: 'add-one',
  adjustmentType: 'ChangeInCapacity',
  scalingAdjustment: 1,
  cooldown: 60,
};

const autoScalingMock = mockClient(AutoScalingClient);
const cloudWatchMock = mockClient(CloudWatchClient);
const routes = createScalingRoutes(createTestContext());

function alarm(name: string, alarmActions: string[] = []): MetricAlarm {
  return {
    AlarmName: name,
    AlarmArn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${name}`,
    StateValue: 'OK',
    Namespace: 'AWS/EC2',
    MetricName: 'CPUUtilization',
    Dimensions: [{ Name: 'AutoScalingGroupName', Value: GROUP_NAME }],
    Statistic: 'Average',
    Period: 60,
    EvaluationPeriods: 2,
    Threshold: 80,
    ComparisonOperator: 'GreaterThanThreshold',
    TreatMissingData: 'ignore',
    AlarmActions: alarmActions,
  };
}

beforeEach(() => {
  autoScalingMock.reset();
  cloudWatchMock.reset();
  autoScalingMock.on(PutScalingPolicyCommand).resolves({ PolicyARN: POLICY_ARN });
  autoScalingMock.on(DeletePolicyCommand).resolves({});
  autoScalingMock.on(ExecutePolicyCommand).resolves({});
  autoScalingMock.on(PutScheduledUpdateGroupActionCommand).resolves({});
  cloudWatchMock.on(PutMetricAlarmCommand).resolves({});
  cloudWatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [] });
});

describe('Auto Scaling scaling routes', () => {
  describe('GET /:autoScalingGroupName/policies', () => {
    it('should name the alarms whose action runs the policy', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      cloudWatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [alarm('busy', [POLICY_ARN]), alarm('other')] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`);

      // Assert
      expect(response.body).toEqual({
        policies: [
          expect.objectContaining({
            policyName: 'add-one',
            policyType: 'SimpleScaling',
            scalingAdjustment: 1,
            cooldown: 60,
            alarmNames: ['busy'],
          }),
        ],
      });
    });
  });

  describe('POST /:autoScalingGroupName/policies', () => {
    it('should add the policy to the alarm and keep the settings of the alarm', async () => {
      // Arrange
      autoScalingMock
        .on(DescribePoliciesCommand)
        .resolvesOnce({ ScalingPolicies: [] })
        .resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      cloudWatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [alarm('busy', [TOPIC_ARN])] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
        ...SIMPLE_POLICY_BODY,
        alarmName: 'busy',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        PolicyName: 'add-one',
        PolicyType: 'SimpleScaling',
        AdjustmentType: 'ChangeInCapacity',
        ScalingAdjustment: 1,
        Cooldown: 60,
      });
      expect(cloudWatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toMatchObject({
        AlarmName: 'busy',
        AlarmActions: [TOPIC_ARN, POLICY_ARN],
        Dimensions: [{ Name: 'AutoScalingGroupName', Value: GROUP_NAME }],
        Threshold: 80,
        EvaluationPeriods: 2,
        TreatMissingData: 'ignore',
      });
    });

    it('should send the bounds of a step policy', async () => {
      // Arrange
      autoScalingMock
        .on(DescribePoliciesCommand)
        .resolvesOnce({ ScalingPolicies: [] })
        .resolves({ ScalingPolicies: [SIMPLE_POLICY] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
        policyType: 'StepScaling',
        policyName: 'steps',
        adjustmentType: 'PercentChangeInCapacity',
        minAdjustmentMagnitude: 2,
        metricAggregationType: 'Average',
        instanceWarmup: 30,
        steps: [
          { lowerBound: 0, upperBound: 10, adjustment: 10 },
          { lowerBound: 10, adjustment: 30 },
        ],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)[0]?.args[0].input).toMatchObject(
        {
          PolicyType: 'StepScaling',
          AdjustmentType: 'PercentChangeInCapacity',
          MinAdjustmentMagnitude: 2,
          MetricAggregationType: 'Average',
          EstimatedInstanceWarmup: 30,
          StepAdjustments: [
            { MetricIntervalLowerBound: 0, MetricIntervalUpperBound: 10, ScalingAdjustment: 10 },
            { MetricIntervalLowerBound: 10, ScalingAdjustment: 30 },
          ],
        },
      );
    });

    it('should refuse a missing alarm before it makes the policy', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
        ...SIMPLE_POLICY_BODY,
        alarmName: 'gone',
      });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'AlarmNotFound' } });
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)).toHaveLength(0);
    });

    it('should delete the new policy when the alarm refuses it', async () => {
      // Arrange
      autoScalingMock
        .on(DescribePoliciesCommand)
        .resolvesOnce({ ScalingPolicies: [] })
        .resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      cloudWatchMock.on(DescribeAlarmsCommand).resolves({ MetricAlarms: [alarm('busy')] });
      cloudWatchMock.on(PutMetricAlarmCommand).rejects(new Error('refused'));

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
        ...SIMPLE_POLICY_BODY,
        alarmName: 'busy',
      });

      // Assert
      expect(response.status).toBe(500);
      expect(autoScalingMock.commandCalls(DeletePolicyCommand)).toHaveLength(1);
    });

    it('should answer 409 for a name the group already has', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });

      // Act
      const response = await callRoutes(
        routes,
        `/${GROUP_NAME}/policies`,
        'POST',
        SIMPLE_POLICY_BODY,
      );

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'AlreadyExistsFault' } });
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)).toHaveLength(0);
    });
  });

  describe('PATCH /:autoScalingGroupName/policies/:policyName', () => {
    const POLICY_PATH = `/${GROUP_NAME}/policies/add-one`;
    const METRIC_MATH_ALARM: MetricAlarm = {
      AlarmName: 'math',
      Dimensions: [],
      Metrics: [{ Id: 'e1', Expression: 'm1 * 2', ReturnData: true }],
      EvaluationPeriods: 1,
      Threshold: 80,
      ComparisonOperator: 'GreaterThanThreshold',
      AlarmActions: [POLICY_ARN],
    };

    function alarmCalls() {
      return cloudWatchMock.commandCalls(PutMetricAlarmCommand).map((call) => call.args[0].input);
    }

    /** What the call sends, without the settings that are not set. */
    function sentPolicies(): unknown {
      return JSON.parse(
        JSON.stringify(
          autoScalingMock.commandCalls(PutScalingPolicyCommand).map((call) => call.args[0].input),
        ),
      );
    }

    /** The service looks up one alarm by name, and lists all of them. */
    function stubAlarms(...alarms: MetricAlarm[]): void {
      cloudWatchMock.on(DescribeAlarmsCommand).callsFake((input: { AlarmNames?: string[] }) => ({
        MetricAlarms: alarms.filter(
          ({ AlarmName }) => !input.AlarmNames || input.AlarmNames.includes(AlarmName ?? ''),
        ),
      }));
    }

    it('should move the policy to the other alarm and keep it disabled', async () => {
      // Arrange
      autoScalingMock
        .on(DescribePoliciesCommand)
        .resolves({ ScalingPolicies: [{ ...SIMPLE_POLICY, Enabled: false }] });
      stubAlarms(alarm('old', [POLICY_ARN]), alarm('new'), alarm('also', [POLICY_ARN]));

      // Act
      const response = await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'SimpleScaling',
        scalingAdjustment: 2,
        alarmName: 'new',
        replacedAlarmName: 'old',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(sentPolicies()).toEqual([
        expect.objectContaining({ ScalingAdjustment: 2, Cooldown: 60, Enabled: false }),
      ]);
      expect(alarmCalls()).toEqual([
        expect.objectContaining({ AlarmName: 'new', AlarmActions: [POLICY_ARN] }),
        expect.objectContaining({ AlarmName: 'old', AlarmActions: [] }),
      ]);
    });

    it('should link the first alarm of a policy that had none', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      stubAlarms(alarm('new'));

      // Act
      const response = await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'SimpleScaling',
        alarmName: 'new',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(alarmCalls()).toEqual([
        expect.objectContaining({ AlarmName: 'new', AlarmActions: [POLICY_ARN] }),
      ]);
    });

    it('should leave alarms and unset times alone when an edit does not name them', async () => {
      // Arrange
      const withoutCooldown = { ...SIMPLE_POLICY, Cooldown: undefined };
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [withoutCooldown] });
      stubAlarms(alarm('first', [POLICY_ARN]), alarm('second', [POLICY_ARN]));

      // Act
      const response = await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'SimpleScaling',
        scalingAdjustment: 3,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(alarmCalls()).toEqual([]);
      expect(sentPolicies()).toEqual([
        {
          AutoScalingGroupName: GROUP_NAME,
          PolicyName: 'add-one',
          PolicyType: 'SimpleScaling',
          AdjustmentType: 'ChangeInCapacity',
          ScalingAdjustment: 3,
          Enabled: true,
        },
      ]);
    });

    it('should take a time away when the edit clears it', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });

      // Act
      await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'SimpleScaling',
        cooldown: null,
      });

      // Assert
      expect(sentPolicies()).toEqual([expect.not.objectContaining({ Cooldown: 60 })]);
    });

    it('should leave the dimensions of a metric math alarm out', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      stubAlarms(METRIC_MATH_ALARM, alarm('new'));

      // Act
      const response = await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'SimpleScaling',
        alarmName: 'new',
        replacedAlarmName: 'math',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(alarmCalls()[1]).toMatchObject({
        AlarmName: 'math',
        AlarmActions: [],
        Metrics: METRIC_MATH_ALARM.Metrics,
        Dimensions: undefined,
      });
    });

    it('should undo the edit when the old alarm cannot let go of the policy', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      stubAlarms(alarm('old', [POLICY_ARN]), alarm('new', [TOPIC_ARN]));
      cloudWatchMock
        .on(PutMetricAlarmCommand, { AlarmName: 'old' })
        .rejects(new Error('alarm refused'));

      // Act
      const response = await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'SimpleScaling',
        scalingAdjustment: 5,
        alarmName: 'new',
        replacedAlarmName: 'old',
      });

      // Assert
      expect(response.status).toBe(500);
      expect(alarmCalls().at(-1)).toMatchObject({ AlarmName: 'new', AlarmActions: [TOPIC_ARN] });
      expect(sentPolicies()).toEqual([
        expect.objectContaining({ ScalingAdjustment: 5 }),
        expect.objectContaining({ ScalingAdjustment: 1 }),
      ]);
    });

    it('should change one setting of a predictive policy and keep the others', async () => {
      // Arrange
      const specification = {
        TargetValue: 40,
        PredefinedMetricPairSpecification: { PredefinedMetricType: 'ASGCPUUtilization' as const },
      };
      autoScalingMock.on(DescribePoliciesCommand).resolves({
        ScalingPolicies: [
          {
            PolicyName: 'add-one',
            PolicyType: 'PredictiveScaling',
            PredictiveScalingConfiguration: {
              MetricSpecifications: [specification],
              Mode: 'ForecastOnly',
              MaxCapacityBreachBehavior: 'IncreaseMaxCapacity',
              MaxCapacityBuffer: 10,
            },
          },
        ],
      });

      // Act
      await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'PredictiveScaling',
        targetValue: 55,
        maxCapacityBuffer: null,
      });

      // Assert
      expect(sentPolicies()).toEqual([
        {
          AutoScalingGroupName: GROUP_NAME,
          PolicyName: 'add-one',
          PolicyType: 'PredictiveScaling',
          PredictiveScalingConfiguration: {
            MetricSpecifications: [{ ...specification, TargetValue: 55 }],
            Mode: 'ForecastOnly',
            MaxCapacityBreachBehavior: 'HonorMaxCapacity',
          },
        },
      ]);
    });

    it('should refuse another policy type', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });

      // Act
      const response = await callRoutes(routes, POLICY_PATH, 'PATCH', {
        policyType: 'StepScaling',
        instanceWarmup: 30,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)).toHaveLength(0);
    });
  });

  describe('policy actions', () => {
    it('should send the whole policy back when it is disabled', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies/add-one/enabled`, 'PUT', {
        enabled: false,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)[0]?.args[0].input).toMatchObject(
        { PolicyType: 'SimpleScaling', ScalingAdjustment: 1, Cooldown: 60, Enabled: false },
      );
    });

    it('should execute a step policy with its metric value and threshold', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies/steps/execute`, 'POST', {
        metricValue: 95,
        breachThreshold: 80,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(ExecutePolicyCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        PolicyName: 'steps',
        MetricValue: 95,
        BreachThreshold: 80,
      });
    });

    it('should take a deleted policy off its alarm', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [SIMPLE_POLICY] });
      cloudWatchMock
        .on(DescribeAlarmsCommand)
        .resolves({ MetricAlarms: [alarm('busy', [TOPIC_ARN, POLICY_ARN])] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies/add-one`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(DeletePolicyCommand)).toHaveLength(1);
      expect(cloudWatchMock.commandCalls(PutMetricAlarmCommand)[0]?.args[0].input).toMatchObject({
        AlarmName: 'busy',
        AlarmActions: [TOPIC_ARN],
      });
    });
  });

  describe('scheduled actions', () => {
    const START = '2030-01-01T08:00:00.000Z';

    it('should create a recurring action with its time zone', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeScheduledActionsCommand)
        .resolves({ ScheduledUpdateGroupActions: [] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/scheduled-actions`, 'POST', {
        name: 'morning',
        desiredCapacity: 2,
        recurrence: '0 8 * * 1-5',
        timeZone: 'Europe/Athens',
        startTime: START,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ scheduledAction: { name: 'morning' } });
      expect(
        autoScalingMock.commandCalls(PutScheduledUpdateGroupActionCommand)[0]?.args[0].input,
      ).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        ScheduledActionName: 'morning',
        DesiredCapacity: 2,
        Recurrence: '0 8 * * 1-5',
        TimeZone: 'Europe/Athens',
        StartTime: new Date(START),
      });
    });

    it('should answer 409 for a taken name and 404 for an edit of a missing action', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeScheduledActionsCommand)
        .resolvesOnce({ ScheduledUpdateGroupActions: [{ ScheduledActionName: 'morning' }] })
        .resolves({ ScheduledUpdateGroupActions: [] });
      const body = { name: 'morning', desiredCapacity: 1, startTime: START };

      // Act
      const taken = await callRoutes(routes, `/${GROUP_NAME}/scheduled-actions`, 'POST', body);
      const missing = await callRoutes(
        routes,
        `/${GROUP_NAME}/scheduled-actions/morning`,
        'PATCH',
        { desiredCapacity: 1 },
      );

      // Assert
      expect(taken.status).toBe(409);
      expect(missing.status).toBe(404);
      expect(autoScalingMock.commandCalls(PutScheduledUpdateGroupActionCommand)).toHaveLength(0);
    });

    it('should send the current settings along with the changed ones', async () => {
      // Arrange
      autoScalingMock.on(DescribeScheduledActionsCommand).resolves({
        ScheduledUpdateGroupActions: [
          {
            ScheduledActionName: 'morning',
            MinSize: 1,
            DesiredCapacity: 2,
            Recurrence: '0 8 * * *',
            TimeZone: 'Europe/Athens',
            StartTime: new Date(START),
          },
        ],
      });

      // Act
      const response = await callRoutes(
        routes,
        `/${GROUP_NAME}/scheduled-actions/morning`,
        'PATCH',
        { minSize: null, maxSize: 4 },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(
        autoScalingMock.commandCalls(PutScheduledUpdateGroupActionCommand)[0]?.args[0].input,
      ).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        ScheduledActionName: 'morning',
        MinSize: undefined,
        MaxSize: 4,
        DesiredCapacity: 2,
        Recurrence: '0 8 * * *',
        TimeZone: 'Europe/Athens',
        StartTime: new Date(START),
        EndTime: undefined,
      });
    });

    it('should refuse an edit that leaves an action without any time', async () => {
      // Arrange
      autoScalingMock.on(DescribeScheduledActionsCommand).resolves({
        ScheduledUpdateGroupActions: [
          { ScheduledActionName: 'morning', MinSize: 1, Recurrence: '0 8 * * *' },
        ],
      });

      // Act
      const response = await callRoutes(
        routes,
        `/${GROUP_NAME}/scheduled-actions/morning`,
        'PATCH',
        { recurrence: null },
      );

      // Assert
      expect(response.status).toBe(400);
      expect(autoScalingMock.commandCalls(PutScheduledUpdateGroupActionCommand)).toHaveLength(0);
    });

    it('should refuse an action without a size, and one that never starts', async () => {
      // Act
      const noSize = await callRoutes(routes, `/${GROUP_NAME}/scheduled-actions`, 'POST', {
        name: 'a',
        startTime: START,
      });
      const noStart = await callRoutes(routes, `/${GROUP_NAME}/scheduled-actions`, 'POST', {
        name: 'a',
        desiredCapacity: 1,
      });

      // Assert
      expect(noSize.status).toBe(400);
      expect(noStart.status).toBe(400);
    });
  });
});
