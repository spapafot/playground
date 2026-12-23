import {
  AutoScalingClient,
  DeletePolicyCommand,
  DescribePoliciesCommand,
  GetPredictiveScalingForecastCommand,
  type PredictiveScalingConfiguration,
  PutScalingPolicyCommand,
  type ScalingPolicy,
} from '@aws-sdk/client-auto-scaling';
import { CloudWatchClient, DescribeAlarmsCommand } from '@aws-sdk/client-cloudwatch';
import {
  DescribeTargetGroupsCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createScalingRoutes } from './scaling-routes.js';

const GROUP_NAME = 'web';
const ELB_ARN_PREFIX = 'arn:aws:elasticloadbalancing:us-east-1:000000000000';
const TARGET_GROUP_ARN = `${ELB_ARN_PREFIX}:targetgroup/api/0123456789abcdef`;
const RESOURCE_LABEL = 'app/front/fedcba9876543210/targetgroup/api/0123456789abcdef';

const POLICY_BODY = {
  policyType: 'PredictiveScaling',
  policyName: 'ahead',
  metricType: 'ASGCPUUtilization',
  targetValue: 40,
  scalesFromForecast: false,
  schedulingBufferSeconds: 300,
};

const autoScalingMock = mockClient(AutoScalingClient);
const cloudWatchMock = mockClient(CloudWatchClient);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const routes = createScalingRoutes(createTestContext());

function predictivePolicy(configuration: PredictiveScalingConfiguration): ScalingPolicy {
  return {
    AutoScalingGroupName: GROUP_NAME,
    PolicyName: 'ahead',
    PolicyARN: 'arn:aws:autoscaling:us-east-1:000000000000:scalingPolicy:1:policyName/ahead',
    PolicyType: 'PredictiveScaling',
    Enabled: true,
    PredictiveScalingConfiguration: configuration,
  };
}

const CPU_POLICY = predictivePolicy({
  MetricSpecifications: [
    {
      TargetValue: 40,
      PredefinedMetricPairSpecification: { PredefinedMetricType: 'ASGCPUUtilization' },
    },
  ],
  Mode: 'ForecastAndScale',
  SchedulingBufferTime: 120,
  MaxCapacityBreachBehavior: 'IncreaseMaxCapacity',
  MaxCapacityBuffer: 10,
});

/** No policy of that name before the create, and the new one after it. */
function mockCreatedPolicy(policy: ScalingPolicy): void {
  autoScalingMock
    .on(DescribePoliciesCommand)
    .resolvesOnce({ ScalingPolicies: [] })
    .resolves({ ScalingPolicies: [policy] });
}

function sentConfiguration(): PredictiveScalingConfiguration | undefined {
  return autoScalingMock.commandCalls(PutScalingPolicyCommand)[0]?.args[0].input
    .PredictiveScalingConfiguration;
}

beforeEach(() => {
  autoScalingMock.reset();
  cloudWatchMock.reset();
  elbv2Mock.reset();
  autoScalingMock.on(PutScalingPolicyCommand).resolves({ PolicyARN: CPU_POLICY.PolicyARN });
  autoScalingMock.on(DeletePolicyCommand).resolves({});
});

describe('predictive scaling policies', () => {
  it('should list the settings of a policy without asking for alarms', async () => {
    // Arrange
    autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [CPU_POLICY] });

    // Act
    const response = await callRoutes(routes, `/${GROUP_NAME}/policies`);

    // Assert
    expect(response.body).toMatchObject({
      policies: [
        {
          policyName: 'ahead',
          targetTracking: null,
          alarmNames: [],
          predictive: {
            metricType: 'ASGCPUUtilization',
            resourceLabel: null,
            targetValue: 40,
            scalesFromForecast: true,
            schedulingBufferSeconds: 120,
            maxCapacityBuffer: 10,
          },
        },
      ],
    });
    expect(cloudWatchMock.commandCalls(DescribeAlarmsCommand)).toHaveLength(0);
  });

  it('should list a policy with other metrics without a metric type', async () => {
    // Arrange
    const separateMetrics = predictivePolicy({
      MetricSpecifications: [
        {
          TargetValue: 40,
          PredefinedScalingMetricSpecification: {
            PredefinedMetricType: 'ASGAverageCPUUtilization',
          },
          PredefinedLoadMetricSpecification: { PredefinedMetricType: 'ASGTotalCPUUtilization' },
        },
      ],
      Mode: 'ForecastOnly',
      MaxCapacityBreachBehavior: 'HonorMaxCapacity',
    });
    autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [separateMetrics] });

    // Act
    const response = await callRoutes(routes, `/${GROUP_NAME}/policies`);

    // Assert
    expect(response.body).toMatchObject({
      policies: [
        {
          predictive: {
            metricType: null,
            targetValue: 40,
            scalesFromForecast: false,
            maxCapacityBuffer: null,
          },
        },
      ],
    });
  });

  it('should create a policy that only forecasts and keeps to the maximum capacity', async () => {
    // Arrange
    mockCreatedPolicy(CPU_POLICY);

    // Act
    const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', POLICY_BODY);

    // Assert
    expect(response.status).toBe(201);
    expect(sentConfiguration()).toEqual({
      MetricSpecifications: [
        {
          TargetValue: 40,
          PredefinedMetricPairSpecification: {
            PredefinedMetricType: 'ASGCPUUtilization',
            ResourceLabel: undefined,
          },
        },
      ],
      Mode: 'ForecastOnly',
      SchedulingBufferTime: 300,
      MaxCapacityBreachBehavior: 'HonorMaxCapacity',
      MaxCapacityBuffer: undefined,
    });
  });

  it('should send a buffer of 0 percent as a raised maximum', async () => {
    // Arrange
    mockCreatedPolicy(CPU_POLICY);

    // Act
    await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
      ...POLICY_BODY,
      scalesFromForecast: true,
      maxCapacityBuffer: 0,
    });

    // Assert
    expect(sentConfiguration()).toMatchObject({
      Mode: 'ForecastAndScale',
      MaxCapacityBreachBehavior: 'IncreaseMaxCapacity',
      MaxCapacityBuffer: 0,
    });
  });

  it('should name the load balancer and target group of the request count', async () => {
    // Arrange
    mockCreatedPolicy(CPU_POLICY);
    elbv2Mock.on(DescribeTargetGroupsCommand).resolves({
      TargetGroups: [
        {
          TargetGroupArn: TARGET_GROUP_ARN,
          LoadBalancerArns: [`${ELB_ARN_PREFIX}:loadbalancer/app/front/fedcba9876543210`],
        },
      ],
    });

    // Act
    await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
      ...POLICY_BODY,
      metricType: 'ALBRequestCount',
      targetGroupArn: TARGET_GROUP_ARN,
    });

    // Assert
    expect(sentConfiguration()?.MetricSpecifications?.[0]).toMatchObject({
      PredefinedMetricPairSpecification: {
        PredefinedMetricType: 'ALBRequestCount',
        ResourceLabel: RESOURCE_LABEL,
      },
    });
  });

  it.each([
    ['a request count without a target group', { metricType: 'ALBRequestCount' }],
    ['a target value of 0', { targetValue: 0 }],
    ['a launch more than an hour ahead', { schedulingBufferSeconds: 3601 }],
    ['a buffer above 100 percent', { maxCapacityBuffer: 101 }],
  ])('should refuse %s', async (_case, changes) => {
    // Act
    const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
      ...POLICY_BODY,
      ...changes,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(autoScalingMock.calls()).toHaveLength(0);
  });
});

describe('GET /:autoScalingGroupName/policies/:policyName/forecast', () => {
  const FIRST_HOUR = new Date('2030-01-01T08:00:00.000Z');
  const SECOND_HOUR = new Date('2030-01-01T09:00:00.000Z');

  it('should leave out the hours that have no forecast', async () => {
    // Arrange
    autoScalingMock.on(GetPredictiveScalingForecastCommand).resolves({
      LoadForecast: [
        {
          Timestamps: [FIRST_HOUR, SECOND_HOUR],
          Values: [Number.NaN, 85.5],
          MetricSpecification: undefined,
        },
      ],
      CapacityForecast: { Timestamps: [FIRST_HOUR, SECOND_HOUR], Values: [Number.NaN, 3] },
      UpdateTime: FIRST_HOUR,
    });

    // Act
    const response = await callRoutes(routes, `/${GROUP_NAME}/policies/ahead/forecast`);

    // Assert
    expect(response.body).toMatchObject({
      forecast: {
        load: [{ timestamp: SECOND_HOUR.toISOString(), value: 85.5 }],
        capacity: [{ timestamp: SECOND_HOUR.toISOString(), value: 3 }],
      },
    });
  });

  it('should ask for the next two days', async () => {
    // Arrange
    autoScalingMock.on(GetPredictiveScalingForecastCommand).resolves({});

    // Act
    const response = await callRoutes(routes, `/${GROUP_NAME}/policies/ahead/forecast`);

    // Assert
    const input = autoScalingMock.commandCalls(GetPredictiveScalingForecastCommand)[0]?.args[0]
      .input;
    const hours =
      ((input?.EndTime?.getTime() ?? 0) - (input?.StartTime?.getTime() ?? 0)) / 3_600_000;
    expect(input).toMatchObject({ AutoScalingGroupName: GROUP_NAME, PolicyName: 'ahead' });
    expect(hours).toBe(48);
    expect(response.body).toMatchObject({ forecast: { load: [], capacity: [] } });
  });
});
