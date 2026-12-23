import {
  ApplicationAutoScalingClient,
  DeleteScalingPolicyCommand,
  DeregisterScalableTargetCommand,
  DescribeScalableTargetsCommand,
  DescribeScalingActivitiesCommand,
  DescribeScalingPoliciesCommand,
  PutScalingPolicyCommand,
  RegisterScalableTargetCommand,
} from '@aws-sdk/client-application-auto-scaling';
import {
  CreateServiceCommand,
  DeleteServiceCommand,
  DescribeServicesCommand,
  ECSClient,
  UpdateServiceCommand,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  answerServiceAfterCreate,
  callRoute,
  createTestEcsContext,
  ecsError,
  withApiErrors,
} from '../ecs-test-context.js';
import { createServicesRoutes } from '../services/routes.js';
import { createAutoScalingRoutes } from './routes.js';

const scalingMock = mockClient(ApplicationAutoScalingClient);
const ecsMock = mockClient(ECSClient);

const SERVICES_PATH = '/clusters/prod/services';
const AUTO_SCALING_PATH = `${SERVICES_PATH}/web/auto-scaling`;
const TARGET = {
  ServiceNamespace: 'ecs' as const,
  ResourceId: 'service/prod/web',
  ScalableDimension: 'ecs:service:DesiredCount' as const,
};
const CPU_METRIC = 'ECSServiceAverageCPUUtilization';
const MEMORY_METRIC = 'ECSServiceAverageMemoryUtilization';
const POLICY_INPUT = {
  policyName: 'cpu',
  metric: CPU_METRIC,
  targetValue: 50,
  scaleOutCooldown: 60,
  scaleInCooldown: 120,
  disableScaleIn: false,
};
const INPUT = { minCapacity: 1, maxCapacity: 4, policies: [POLICY_INPUT] };
const CREATE_BODY = {
  serviceName: 'web',
  taskDefinition: 'web:1',
  desiredCount: 1,
  launchType: 'FARGATE',
  deployment: {
    minimumHealthyPercent: 100,
    maximumPercent: 200,
    circuitBreaker: { enable: true, rollback: true },
  },
};

function trackingPolicy(policyName: string, metric: string) {
  return {
    ...TARGET,
    PolicyARN: `arn:${policyName}`,
    PolicyName: policyName,
    PolicyType: 'TargetTrackingScaling' as const,
    CreationTime: new Date('2026-12-01T10:00:00Z'),
    TargetTrackingScalingPolicyConfiguration: {
      TargetValue: 50,
      ScaleOutCooldown: 60,
      ScaleInCooldown: 120,
      PredefinedMetricSpecification: { PredefinedMetricType: metric as typeof CPU_METRIC },
    },
    Alarms: [{ AlarmName: `${policyName}-high`, AlarmARN: `arn:${policyName}-high` }],
  };
}

const STEP_POLICY = {
  ...trackingPolicy('step', CPU_METRIC),
  PolicyType: 'StepScaling' as const,
  TargetTrackingScalingPolicyConfiguration: undefined,
};

function routes() {
  const context = createTestEcsContext();
  const autoScaling = createAutoScalingRoutes(context);
  autoScaling.route('/', createServicesRoutes(context));
  return withApiErrors(autoScaling);
}

describe('ECS service auto scaling', () => {
  beforeEach(() => {
    scalingMock.reset();
    ecsMock.reset();
    scalingMock.on(DescribeScalingPoliciesCommand).resolves({ ScalingPolicies: [] });
    scalingMock.on(DescribeScalingActivitiesCommand).resolves({ ScalingActivities: [] });
    ecsMock.on(DescribeServicesCommand).resolves({
      services: [{ serviceName: 'web', status: 'ACTIVE' }],
    });
  });

  it('should answer the limits, the policies and the newest activity first', async () => {
    // Arrange
    scalingMock.on(DescribeScalableTargetsCommand).resolves({
      ScalableTargets: [
        { ...TARGET, MinCapacity: 1, MaxCapacity: 4, RoleARN: '', CreationTime: undefined },
      ],
    });
    scalingMock.on(DescribeScalingPoliciesCommand).resolves({
      ScalingPolicies: [trackingPolicy('cpu', CPU_METRIC), STEP_POLICY],
    });
    const activity = (id: string, startTime: string) => ({
      ...TARGET,
      ActivityId: id,
      Description: 'Setting desired count to 2.',
      Cause: 'alarm',
      StatusCode: 'Successful' as const,
      StartTime: new Date(startTime),
    });
    scalingMock.on(DescribeScalingActivitiesCommand).resolves({
      ScalingActivities: [
        activity('old', '2026-12-01T10:00:00Z'),
        activity('new', '2026-12-01T11:00:00Z'),
      ],
    });

    // Act
    const response = await callRoute(routes(), AUTO_SCALING_PATH);

    // Assert
    expect(response.body).toMatchObject({
      autoScaling: {
        minCapacity: 1,
        maxCapacity: 4,
        policies: [
          { policyName: 'cpu', metric: CPU_METRIC, targetValue: 50, alarmNames: ['cpu-high'] },
          { policyName: 'step', policyType: 'StepScaling', metric: null },
        ],
        activities: [{ activityId: 'new' }, { activityId: 'old' }],
      },
    });
  });

  it('should answer null for a service without auto scaling', async () => {
    // Arrange
    scalingMock.on(DescribeScalableTargetsCommand).resolves({ ScalableTargets: [] });

    // Act
    const response = await callRoute(routes(), AUTO_SCALING_PATH);

    // Assert
    expect(response).toEqual({ status: 200, body: { autoScaling: null } });
  });

  it('should delete policies that are gone or changed their metric and keep step policies', async () => {
    // Arrange
    scalingMock.on(DescribeScalableTargetsCommand).resolves({ ScalableTargets: [] });
    scalingMock.on(DescribeScalingPoliciesCommand).resolves({
      ScalingPolicies: [
        trackingPolicy('cpu', MEMORY_METRIC),
        trackingPolicy('old', CPU_METRIC),
        STEP_POLICY,
      ],
    });

    // Act
    const response = await callRoute(routes(), AUTO_SCALING_PATH, 'PUT', INPUT);

    // Assert
    expect(response.status).toBe(200);
    expect(scalingMock.commandCalls(RegisterScalableTargetCommand)[0]?.args[0].input).toEqual({
      ...TARGET,
      MinCapacity: 1,
      MaxCapacity: 4,
    });
    expect(
      scalingMock
        .commandCalls(DeleteScalingPolicyCommand)
        .map((call) => call.args[0].input.PolicyName),
    ).toEqual(['cpu', 'old']);
    expect(scalingMock.commandCalls(PutScalingPolicyCommand)[0]?.args[0].input).toEqual({
      ...TARGET,
      PolicyName: 'cpu',
      PolicyType: 'TargetTrackingScaling',
      TargetTrackingScalingPolicyConfiguration: {
        TargetValue: 50,
        PredefinedMetricSpecification: { PredefinedMetricType: CPU_METRIC },
        ScaleOutCooldown: 60,
        ScaleInCooldown: 120,
        DisableScaleIn: false,
      },
    });
  });

  it.each([
    ['a maximum below the minimum', { ...INPUT, minCapacity: 5 }],
    ['a target above 100 percent', { ...INPUT, policies: [{ ...POLICY_INPUT, targetValue: 101 }] }],
    [
      'two policies for one metric',
      { ...INPUT, policies: [POLICY_INPUT, { ...POLICY_INPUT, policyName: 'cpu-2' }] },
    ],
    [
      'two policies with one name',
      { ...INPUT, policies: [POLICY_INPUT, { ...POLICY_INPUT, metric: MEMORY_METRIC }] },
    ],
  ])('should answer 400 for %s', async (_case, input) => {
    // Act
    const response = await callRoute(routes(), AUTO_SCALING_PATH, 'PUT', input);

    // Assert
    expect(response.status).toBe(400);
    expect(scalingMock.calls()).toHaveLength(0);
  });

  it('should deregister a service, also when it has no auto scaling', async () => {
    // Arrange
    scalingMock
      .on(DeregisterScalableTargetCommand)
      .resolvesOnce({})
      .rejectsOnce(ecsError('ObjectNotFoundException'));

    // Act
    const first = await callRoute(routes(), AUTO_SCALING_PATH, 'DELETE');
    const second = await callRoute(routes(), AUTO_SCALING_PATH, 'DELETE');

    // Assert
    expect([first.status, second.status]).toEqual([204, 204]);
  });

  it('should delete a new service again when its auto scaling is refused', async () => {
    // Arrange
    answerServiceAfterCreate(ecsMock, { serviceName: 'web', status: 'ACTIVE' });
    scalingMock.on(RegisterScalableTargetCommand).rejects(ecsError('ValidationException', 'No.'));

    // Act
    const response = await callRoute(routes(), SERVICES_PATH, 'POST', {
      ...CREATE_BODY,
      autoScaling: INPUT,
    });

    // Assert
    expect(response).toMatchObject({ status: 400, body: { error: { message: 'No.' } } });
    expect(ecsMock.commandCalls(CreateServiceCommand)).toHaveLength(1);
    expect(ecsMock.commandCalls(DeleteServiceCommand)[0]?.args[0].input.force).toBe(true);
  });

  it('should end auto scaling before a deleted service is scaled to 0', async () => {
    // Arrange
    const steps: string[] = [];
    scalingMock.on(DeregisterScalableTargetCommand).callsFake(() => {
      steps.push('deregister');
      return {};
    });
    ecsMock.on(UpdateServiceCommand).callsFake(() => {
      steps.push('scale to 0');
      return {};
    });

    // Act
    const response = await callRoute(routes(), `${SERVICES_PATH}/web`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(steps).toEqual(['deregister', 'scale to 0']);
  });
});
