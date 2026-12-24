import {
  AttachInstancesCommand,
  AutoScalingClient,
  type AutoScalingGroup,
  DeleteWarmPoolCommand,
  DescribeAutoScalingGroupsCommand,
  DescribeLifecycleHooksCommand,
  DescribeWarmPoolCommand,
  DetachInstancesCommand,
  EnterStandbyCommand,
  PutLifecycleHookCommand,
  PutWarmPoolCommand,
  SetInstanceProtectionCommand,
  StartInstanceRefreshCommand,
} from '@aws-sdk/client-auto-scaling';
import {
  DescribeInstancesCommand,
  DescribeVolumesCommand,
  EC2Client,
  ModifyInstanceAttributeCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createGroupInstancesRoutes } from './instance-routes.js';

const GROUP_NAME = 'web';
const INSTANCE_ID = 'i-0000000000000000e';
const OTHER_INSTANCE_ID = 'i-0000000000000000f';
const TEMPLATE_ID = 'lt-0000000000000012d';
const GROUP_INSTANCE = {
  InstanceId: INSTANCE_ID,
  AvailabilityZone: 'us-east-1a',
  HealthStatus: 'Healthy',
  ProtectedFromScaleIn: false,
};

const autoScalingMock = mockClient(AutoScalingClient);
const ec2Mock = mockClient(EC2Client);
const routes = createGroupInstancesRoutes(createTestContext());

beforeEach(() => {
  autoScalingMock.reset();
  autoScalingMock.onAnyCommand().resolves({});
  ec2Mock.reset();
  ec2Mock.onAnyCommand().resolves({});
});

function stubGroup(overrides: Partial<AutoScalingGroup> = {}): void {
  autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({
    AutoScalingGroups: [
      {
        AutoScalingGroupName: GROUP_NAME,
        MinSize: 0,
        MaxSize: 2,
        DesiredCapacity: 1,
        DefaultCooldown: 300,
        AvailabilityZones: ['us-east-1a'],
        HealthCheckType: 'EC2',
        CreatedTime: new Date(0),
        ...overrides,
      },
    ],
  });
}

describe('Auto Scaling instance routes', () => {
  describe('instances', () => {
    it('should attach instances to the group', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/instances/attach`, 'POST', {
        instanceIds: [INSTANCE_ID],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(AttachInstancesCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        InstanceIds: [INSTANCE_ID],
      });
    });

    it('should say whether detached and standby instances are replaced', async () => {
      // Arrange
      stubGroup({ Instances: [{ ...GROUP_INSTANCE, LifecycleState: 'InService' }] });

      // Act
      await callRoutes(routes, `/${GROUP_NAME}/instances/detach`, 'POST', {
        instanceIds: [INSTANCE_ID],
        decrementDesiredCapacity: false,
      });
      await callRoutes(routes, `/${GROUP_NAME}/instances/enter-standby`, 'POST', {
        instanceIds: [INSTANCE_ID],
        decrementDesiredCapacity: true,
      });

      // Assert
      expect(
        autoScalingMock.commandCalls(DetachInstancesCommand)[0]?.args[0].input
          .ShouldDecrementDesiredCapacity,
      ).toBe(false);
      expect(
        autoScalingMock.commandCalls(EnterStandbyCommand)[0]?.args[0].input
          .ShouldDecrementDesiredCapacity,
      ).toBe(true);
    });

    it('should lower the desired capacity only for the instances that count in it', async () => {
      // Arrange
      stubGroup({
        Instances: [
          { ...GROUP_INSTANCE, LifecycleState: 'Standby' },
          { ...GROUP_INSTANCE, InstanceId: OTHER_INSTANCE_ID, LifecycleState: 'InService' },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/instances/detach`, 'POST', {
        instanceIds: [INSTANCE_ID, OTHER_INSTANCE_ID],
        decrementDesiredCapacity: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        autoScalingMock.commandCalls(DetachInstancesCommand).map((call) => call.args[0].input),
      ).toEqual([
        {
          AutoScalingGroupName: GROUP_NAME,
          InstanceIds: [OTHER_INSTANCE_ID],
          ShouldDecrementDesiredCapacity: true,
        },
        {
          AutoScalingGroupName: GROUP_NAME,
          InstanceIds: [INSTANCE_ID],
          ShouldDecrementDesiredCapacity: false,
        },
      ]);
    });

    it('should set the scale-in protection', async () => {
      // Act
      const response = await callRoutes(
        routes,
        `/${GROUP_NAME}/instances/scale-in-protection`,
        'PUT',
        { instanceIds: [INSTANCE_ID], protected: true },
      );

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(SetInstanceProtectionCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        InstanceIds: [INSTANCE_ID],
        ProtectedFromScaleIn: true,
      });
    });

    it('should refuse a call without instances', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/instances/attach`, 'POST', {
        instanceIds: [],
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('instance refreshes', () => {
    const PREFERENCES = {
      minHealthyPercentage: 90,
      maxHealthyPercentage: 120,
      skipMatching: true,
      autoRollback: false,
    };

    it('should start a refresh with another launch template version', async () => {
      // Arrange
      stubGroup();
      autoScalingMock.on(StartInstanceRefreshCommand).resolves({ InstanceRefreshId: 'refresh-1' });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/instance-refreshes`, 'POST', {
        ...PREFERENCES,
        launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '2' },
      });

      // Assert
      expect(response).toEqual({ status: 201, body: { instanceRefreshId: 'refresh-1' } });
      expect(
        autoScalingMock.commandCalls(StartInstanceRefreshCommand)[0]?.args[0].input,
      ).toMatchObject({
        Strategy: 'Rolling',
        DesiredConfiguration: { LaunchTemplate: { LaunchTemplateId: TEMPLATE_ID, Version: '2' } },
        Preferences: {
          MinHealthyPercentage: 90,
          MaxHealthyPercentage: 120,
          SkipMatching: true,
          AutoRollback: false,
        },
      });
    });

    it('should keep the mixed instances policy of the group in a refresh', async () => {
      // Arrange
      const overrides = [{ InstanceType: 't3.small' as const, WeightedCapacity: '2' }];
      stubGroup({
        MixedInstancesPolicy: {
          LaunchTemplate: {
            LaunchTemplateSpecification: { LaunchTemplateId: TEMPLATE_ID, Version: '1' },
            Overrides: overrides,
          },
          InstancesDistribution: { OnDemandBaseCapacity: 1 },
        },
      });

      // Act
      await callRoutes(routes, `/${GROUP_NAME}/instance-refreshes`, 'POST', {
        ...PREFERENCES,
        launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '2' },
      });

      // Assert
      expect(
        autoScalingMock.commandCalls(StartInstanceRefreshCommand)[0]?.args[0].input
          .DesiredConfiguration,
      ).toEqual({
        MixedInstancesPolicy: {
          LaunchTemplate: {
            LaunchTemplateSpecification: { LaunchTemplateId: TEMPLATE_ID, Version: '2' },
            Overrides: overrides,
          },
          InstancesDistribution: { OnDemandBaseCapacity: 1 },
        },
      });
    });

    it('should refuse percentages more than 100 apart', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/instance-refreshes`, 'POST', {
        ...PREFERENCES,
        minHealthyPercentage: 50,
        maxHealthyPercentage: 200,
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('lifecycle hooks', () => {
    const HOOK = {
      name: 'warm-up',
      transition: 'autoscaling:EC2_INSTANCE_LAUNCHING',
      heartbeatTimeout: 60,
      defaultResult: 'CONTINUE',
    };

    it('should answer a create with the name of the new hook', async () => {
      // Arrange
      autoScalingMock.on(DescribeLifecycleHooksCommand).resolves({ LifecycleHooks: [] });
      autoScalingMock.on(PutLifecycleHookCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/lifecycle-hooks`, 'POST', HOOK);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ lifecycleHook: { name: HOOK.name } });
    });

    it('should not overwrite a hook of the same name on create', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeLifecycleHooksCommand)
        .resolves({ LifecycleHooks: [{ LifecycleHookName: 'warm-up' }] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/lifecycle-hooks`, 'POST', HOOK);

      // Assert
      expect(response.status).toBe(409);
      expect(autoScalingMock.commandCalls(PutLifecycleHookCommand)).toHaveLength(0);
    });

    it('should change only the setting that is sent', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeLifecycleHooksCommand)
        .resolves({ LifecycleHooks: [{ LifecycleHookName: HOOK.name }] });

      // Act
      const response = await callRoutes(
        routes,
        `/${GROUP_NAME}/lifecycle-hooks/${HOOK.name}`,
        'PATCH',
        { heartbeatTimeout: 90 },
      );

      // Assert
      expect(response.status).toBe(204);
      const input = autoScalingMock.commandCalls(PutLifecycleHookCommand)[0]?.args[0].input;
      expect(JSON.parse(JSON.stringify(input))).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        LifecycleHookName: HOOK.name,
        HeartbeatTimeout: 90,
      });
    });

    it('should refuse a name with a space', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/lifecycle-hooks`, 'POST', {
        ...HOOK,
        name: 'drain it',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(autoScalingMock.commandCalls(PutLifecycleHookCommand)).toHaveLength(0);
    });

    it('should refuse a heartbeat timeout below 30 seconds', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/lifecycle-hooks`, 'POST', {
        ...HOOK,
        heartbeatTimeout: 29,
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('warm pool', () => {
    it('should answer null for a group without one', async () => {
      // Arrange
      autoScalingMock.on(DescribeWarmPoolCommand).resolves({ Instances: [] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`);

      // Assert
      expect(response.body).toEqual({ warmPool: null });
    });

    it('should list the instances of every page', async () => {
      // Arrange
      const configuration = { MinSize: 1, PoolState: 'Stopped' as const };
      autoScalingMock
        .on(DescribeWarmPoolCommand)
        .resolvesOnce({
          WarmPoolConfiguration: configuration,
          Instances: [
            {
              InstanceId: INSTANCE_ID,
              LifecycleState: 'Warmed:Stopped',
              AvailabilityZone: 'us-east-1a',
              HealthStatus: 'Healthy',
              ProtectedFromScaleIn: false,
            },
          ],
          NextToken: 'next',
        })
        .resolves({ WarmPoolConfiguration: configuration, Instances: [] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`);

      // Assert
      expect(response.body).toEqual({
        warmPool: {
          minSize: 1,
          maxPreparedCapacity: null,
          poolState: 'Stopped',
          reuseOnScaleIn: false,
          status: null,
          instances: [
            {
              instanceId: INSTANCE_ID,
              lifecycleState: 'Warmed:Stopped',
              availabilityZone: 'us-east-1a',
              instanceType: null,
            },
          ],
        },
      });
    });

    it('should fall back to the group maximum without a prepared capacity', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`, 'POST', {
        minSize: 0,
        poolState: 'Running',
        reuseOnScaleIn: true,
      });

      // Assert
      expect(response.status).toBe(201);
      expect(autoScalingMock.commandCalls(PutWarmPoolCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        MinSize: 0,
        MaxGroupPreparedCapacity: -1,
        PoolState: 'Running',
        InstanceReusePolicy: { ReuseOnScaleIn: true },
      });
    });

    it('should change only the settings that are sent', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeWarmPoolCommand)
        .resolves({ WarmPoolConfiguration: { MinSize: 1, PoolState: 'Running' } });

      // Act
      const resized = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`, 'PATCH', { minSize: 2 });
      const unlimited = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`, 'PATCH', {
        maxPreparedCapacity: null,
      });

      // Assert
      expect([resized.status, unlimited.status]).toEqual([204, 204]);
      const inputs = autoScalingMock
        .commandCalls(PutWarmPoolCommand)
        .map((call) => call.args[0].input);
      expect(JSON.parse(JSON.stringify(inputs))).toEqual([
        { AutoScalingGroupName: GROUP_NAME, MinSize: 2 },
        { AutoScalingGroupName: GROUP_NAME, MaxGroupPreparedCapacity: -1 },
      ]);
    });

    it('should keep a Multi-Attach volume that others use when the pool is deleted', async () => {
      // Arrange
      const device = '/dev/sdf';
      autoScalingMock
        .on(DescribeWarmPoolCommand)
        .resolvesOnce({ Instances: [], NextToken: 'more' })
        .resolves({ Instances: [{ ...GROUP_INSTANCE, LifecycleState: 'Warmed:Stopped' }] });
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [
          {
            VolumeId: 'vol-0000000000000000f',
            Attachments: [INSTANCE_ID, OTHER_INSTANCE_ID].map((instanceId) => ({
              InstanceId: instanceId,
              Device: device,
              DeleteOnTermination: true,
            })),
          },
        ],
      });
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          { Instances: [{ InstanceId: OTHER_INSTANCE_ID, State: { Name: 'running' } }] },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      const changes = ec2Mock.commandCalls(ModifyInstanceAttributeCommand);
      expect(changes.map((call) => call.args[0].input)).toEqual([
        {
          InstanceId: INSTANCE_ID,
          BlockDeviceMappings: [{ DeviceName: device, Ebs: { DeleteOnTermination: false } }],
        },
      ]);
      const [deletion] = autoScalingMock.commandCalls(DeleteWarmPoolCommand);
      expect(deletion?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        ForceDelete: true,
      });
      expect(changes[0]?.calledBefore(deletion!)).toBe(true);
    });

    it('should not change an existing pool on create, nor create one on edit', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeWarmPoolCommand)
        .resolvesOnce({ WarmPoolConfiguration: { MinSize: 1 } })
        .resolves({});

      // Act
      const taken = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`, 'POST', {
        minSize: 0,
        poolState: 'Stopped',
        reuseOnScaleIn: false,
      });
      const missing = await callRoutes(routes, `/${GROUP_NAME}/warm-pool`, 'PATCH', { minSize: 2 });

      // Assert
      expect([taken.status, missing.status]).toEqual([409, 404]);
      expect(autoScalingMock.commandCalls(PutWarmPoolCommand)).toHaveLength(0);
    });
  });
});
