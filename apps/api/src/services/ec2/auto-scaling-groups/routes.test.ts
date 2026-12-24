import {
  AutoScalingClient,
  AutoScalingServiceException,
  type AutoScalingGroup,
  type Instance as AutoScalingInstance,
  CreateAutoScalingGroupCommand,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
  DescribePoliciesCommand,
  DescribeScalingActivitiesCommand,
  DescribeWarmPoolCommand,
  PutScalingPolicyCommand,
  UpdateAutoScalingGroupCommand,
} from '@aws-sdk/client-auto-scaling';
import {
  DeleteVolumeCommand,
  DescribeInstancesCommand,
  DescribeLaunchTemplateVersionsCommand,
  DescribeLaunchTemplatesCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  type Instance,
  ModifyInstanceAttributeCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import {
  DescribeTargetGroupsCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createAutoScalingGroupsRoutes } from './routes.js';
import { albResourceLabel } from './target-group-options.js';

const GROUP_NAME = 'lc-ec2-asg-web';
const TEMPLATE_ID = 'lt-0000000000000012d';
const INSTANCE_ID = 'i-0000000000000000e';
const OTHER_INSTANCE_ID = 'i-0000000000000000f';
const ROOT_VOLUME_ID = 'vol-0000000000000024d';
const SUBNET_A = 'subnet-00000000000000007';
const SUBNET_B = 'subnet-00000000000000009';
const TARGET_GROUP_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/lc-ec2-asg-tg/9a08756c34866993';
const LOAD_BALANCER_ARN =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:loadbalancer/app/lc-ec2-asg-alb/4052b9b020d88046';
const CREATED = new Date('2026-11-15T09:26:23.389Z');

const autoScalingMock = mockClient(AutoScalingClient);
const ec2Mock = mockClient(EC2Client);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
// No waiting in tests: the cleanup polls until the mocked state answers
const routes = createAutoScalingGroupsRoutes(createTestContext(), {
  pollIntervalMs: 0,
  waitTimeoutMs: 1000,
});

function group(overrides: Partial<AutoScalingGroup> = {}): AutoScalingGroup {
  return {
    AutoScalingGroupName: GROUP_NAME,
    AutoScalingGroupARN: `arn:aws:autoscaling:us-east-1:000000000000:autoScalingGroup:1:autoScalingGroupName/${GROUP_NAME}`,
    MinSize: 1,
    MaxSize: 2,
    DesiredCapacity: 2,
    DefaultCooldown: 300,
    AvailabilityZones: ['us-east-1a', 'us-east-1b'],
    HealthCheckType: 'ELB',
    HealthCheckGracePeriod: 30,
    CreatedTime: CREATED,
    LaunchTemplate: {
      LaunchTemplateId: TEMPLATE_ID,
      LaunchTemplateName: 'lc-ec2-asg-lt',
      Version: '$Default',
    },
    TargetGroupARNs: [TARGET_GROUP_ARN],
    VPCZoneIdentifier: `${SUBNET_A},${SUBNET_B}`,
    TerminationPolicies: ['Default'],
    Instances: [
      {
        InstanceId: INSTANCE_ID,
        AvailabilityZone: 'us-east-1a',
        LifecycleState: 'InService',
        HealthStatus: 'Healthy',
        ProtectedFromScaleIn: false,
        InstanceType: 't3.micro',
        LaunchTemplate: { LaunchTemplateId: TEMPLATE_ID, Version: '$Default' },
      },
      {
        InstanceId: OTHER_INSTANCE_ID,
        AvailabilityZone: 'us-east-1b',
        LifecycleState: 'InService',
        HealthStatus: 'Healthy',
        ProtectedFromScaleIn: false,
        InstanceType: 't3.micro',
      },
    ],
    Tags: [
      {
        ResourceId: GROUP_NAME,
        ResourceType: 'auto-scaling-group',
        Key: 'Name',
        Value: 'web',
        PropagateAtLaunch: true,
      },
    ],
    ...overrides,
  };
}

function ec2Instance(instanceId: string, state: string): Instance {
  return {
    InstanceId: instanceId,
    State: { Name: state as NonNullable<Instance['State']>['Name'] },
    BlockDeviceMappings: [
      { DeviceName: '/dev/xvda', Ebs: { VolumeId: ROOT_VOLUME_ID, DeleteOnTermination: true } },
    ],
  };
}

function reservationsOf(...instances: Instance[]) {
  return { Reservations: [{ ReservationId: 'r-0001', Instances: instances }] };
}

function autoScalingError(name: string, message: string) {
  return new AutoScalingServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  autoScalingMock.reset();
  ec2Mock.reset();
  elbv2Mock.reset();
  autoScalingMock.on(DescribeWarmPoolCommand).resolves({});
});

describe('EC2 Auto Scaling groups routes', () => {
  describe('GET /', () => {
    it('should list the groups with the EC2 state of each instance', async () => {
      // Arrange
      autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({
        AutoScalingGroups: [group()],
      });
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolves(
          reservationsOf(
            ec2Instance(INSTANCE_ID, 'running'),
            ec2Instance(OTHER_INSTANCE_ID, 'terminated'),
          ),
        );

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        autoScalingGroups: [
          expect.objectContaining({
            name: GROUP_NAME,
            createdTime: CREATED.toISOString(),
            launchTemplate: {
              launchTemplateId: TEMPLATE_ID,
              launchTemplateName: 'lc-ec2-asg-lt',
              version: '$Default',
            },
            subnetIds: [SUBNET_A, SUBNET_B],
            desiredCapacity: 2,
            tags: [{ key: 'Name', value: 'web', propagateAtLaunch: true }],
            instances: [
              expect.objectContaining({
                instanceId: INSTANCE_ID,
                lifecycleState: 'InService',
                ec2State: 'running',
              }),
              expect.objectContaining({
                instanceId: OTHER_INSTANCE_ID,
                lifecycleState: 'InService',
                ec2State: 'terminated',
                launchTemplate: null,
              }),
            ],
          }),
        ],
      });
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'instance-id', Values: [INSTANCE_ID, OTHER_INSTANCE_ID] },
      ]);
    });

    it('should not ask EC2 for instances when no group has any', async () => {
      // Arrange
      autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({ AutoScalingGroups: [] });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.body).toEqual({ autoScalingGroups: [] });
      expect(ec2Mock.commandCalls(DescribeInstancesCommand)).toHaveLength(0);
    });
  });

  describe('GET /:autoScalingGroupName', () => {
    it('should show no maintenance policy for the percentages of a removed one', async () => {
      // Arrange
      autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({
        AutoScalingGroups: [
          group({
            Instances: [],
            InstanceMaintenancePolicy: { MinHealthyPercentage: -1, MaxHealthyPercentage: -1 },
          }),
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`);

      // Assert
      expect(response.body).toMatchObject({
        autoScalingGroup: { instanceMaintenancePolicy: null },
      });
    });

    it('should answer 404 when the emulator returns no group', async () => {
      // Arrange
      autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({ AutoScalingGroups: [] });

      // Act
      const response = await callRoutes(routes, '/missing');

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: 'AutoScalingGroupNotFound',
          message: 'The Auto Scaling group missing does not exist.',
        },
      });
    });
  });

  describe('POST /', () => {
    const validBody = {
      name: GROUP_NAME,
      launchTemplateId: TEMPLATE_ID,
      launchTemplateVersion: '$Latest',
      subnetIds: [SUBNET_A, SUBNET_B],
      targetGroupArns: [TARGET_GROUP_ARN],
      healthCheckType: 'ELB',
      healthCheckGracePeriod: 300,
      minSize: 1,
      maxSize: 2,
      desiredCapacity: 1,
      tags: [{ key: 'Name', value: 'web', propagateAtLaunch: true }],
    };

    it('should create the group with its settings and answer it with 201', async () => {
      // Arrange
      autoScalingMock.on(CreateAutoScalingGroupCommand).resolves({});
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: [] })] });

      // Act
      const response = await callRoutes(routes, '/', 'POST', validBody);

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        autoScalingGroup: expect.objectContaining({ name: GROUP_NAME }),
      });
      expect(autoScalingMock.commandCalls(CreateAutoScalingGroupCommand)[0]?.args[0].input).toEqual(
        {
          AutoScalingGroupName: GROUP_NAME,
          LaunchTemplate: { LaunchTemplateId: TEMPLATE_ID, Version: '$Latest' },
          MinSize: 1,
          MaxSize: 2,
          DesiredCapacity: 1,
          VPCZoneIdentifier: `${SUBNET_A},${SUBNET_B}`,
          TargetGroupARNs: [TARGET_GROUP_ARN],
          HealthCheckType: 'ELB',
          HealthCheckGracePeriod: 300,
          Tags: [{ Key: 'Name', Value: 'web', PropagateAtLaunch: true }],
        },
      );
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)).toHaveLength(0);
    });

    it('should create the group with an instance maintenance policy and answer it', async () => {
      // Arrange
      const InstanceMaintenancePolicy = { MinHealthyPercentage: 90, MaxHealthyPercentage: 120 };
      const instanceMaintenancePolicy = { minHealthyPercentage: 90, maxHealthyPercentage: 120 };
      autoScalingMock.on(CreateAutoScalingGroupCommand).resolves({});
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: [], InstanceMaintenancePolicy })] });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        ...validBody,
        instanceMaintenancePolicy,
      });

      // Assert
      expect(
        autoScalingMock.commandCalls(CreateAutoScalingGroupCommand)[0]?.args[0].input,
      ).toMatchObject({ InstanceMaintenancePolicy });
      expect(response.body).toMatchObject({ autoScalingGroup: { instanceMaintenancePolicy } });
    });

    it('should add the target tracking policy with the load balancer resource label', async () => {
      // Arrange
      autoScalingMock.on(CreateAutoScalingGroupCommand).resolves({});
      autoScalingMock.on(PutScalingPolicyCommand).resolves({ PolicyARN: 'arn:policy' });
      autoScalingMock
        .on(DescribePoliciesCommand)
        .resolvesOnce({ ScalingPolicies: [] })
        .resolves({
          ScalingPolicies: [
            { PolicyName: 'Target Tracking Policy', PolicyType: 'TargetTrackingScaling' },
          ],
        });
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: [] })] });
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({
        TargetGroups: [{ TargetGroupArn: TARGET_GROUP_ARN, LoadBalancerArns: [LOAD_BALANCER_ARN] }],
      });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        ...validBody,
        scalingPolicy: {
          policyType: 'TargetTrackingScaling',
          policyName: 'Target Tracking Policy',
          metricType: 'ALBRequestCountPerTarget',
          targetValue: 1000,
          instanceWarmup: 300,
          disableScaleIn: true,
          targetGroupArn: TARGET_GROUP_ARN,
        },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        PolicyName: 'Target Tracking Policy',
        PolicyType: 'TargetTrackingScaling',
        EstimatedInstanceWarmup: 300,
        TargetTrackingConfiguration: {
          PredefinedMetricSpecification: {
            PredefinedMetricType: 'ALBRequestCountPerTarget',
            ResourceLabel:
              'app/lc-ec2-asg-alb/4052b9b020d88046/targetgroup/lc-ec2-asg-tg/9a08756c34866993',
          },
          TargetValue: 1000,
          DisableScaleIn: true,
        },
      });
    });

    it('should delete the new group when its scaling policy is refused', async () => {
      // Arrange
      autoScalingMock.on(CreateAutoScalingGroupCommand).resolves({});
      autoScalingMock.on(DeleteAutoScalingGroupCommand).resolves({});
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [] });
      autoScalingMock
        .on(PutScalingPolicyCommand)
        .rejects(autoScalingError('ValidationError', 'Bad target value'));
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: [] })] });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        ...validBody,
        scalingPolicy: {
          policyType: 'TargetTrackingScaling',
          policyName: 'cpu',
          metricType: 'ASGAverageCPUUtilization',
          targetValue: 50,
          disableScaleIn: false,
        },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(autoScalingMock.commandCalls(DeleteAutoScalingGroupCommand)).toHaveLength(1);
    });

    it('should refuse a desired capacity outside the min and max', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        ...validBody,
        minSize: 2,
        desiredCapacity: 1,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'minSize: Min desired capacity must be equal or less than desired capacity',
        },
      });
      expect(autoScalingMock.commandCalls(CreateAutoScalingGroupCommand)).toHaveLength(0);
    });

    it('should refuse the request count metric without a target group', async () => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        ...validBody,
        scalingPolicy: {
          policyType: 'TargetTrackingScaling',
          policyName: 'p',
          metricType: 'ALBRequestCountPerTarget',
          targetValue: 10,
          disableScaleIn: false,
        },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message:
            'scalingPolicy.targetGroupArn: Choose the target group of the Application Load Balancer',
        },
      });
    });

    it('should pass on the emulator message for a duplicate name', async () => {
      // Arrange
      autoScalingMock
        .on(CreateAutoScalingGroupCommand)
        .rejects(
          autoScalingError('AlreadyExistsFault', 'AutoScalingGroup by this name already exists'),
        );

      // Act
      const response = await callRoutes(routes, '/', 'POST', validBody);

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: {
          code: 'AlreadyExistsFault',
          message: 'AutoScalingGroup by this name already exists',
        },
      });
    });
  });

  describe('PATCH /:autoScalingGroupName', () => {
    const scaleIn = { minSize: 0, maxSize: 2, desiredCapacity: 1 };

    it('should change only the size that is sent', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group()] });
      autoScalingMock.on(UpdateAutoScalingGroupCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'PATCH', { maxSize: 5 });

      // Assert
      expect(response.status).toBe(204);
      const input = autoScalingMock.commandCalls(UpdateAutoScalingGroupCommand)[0]?.args[0].input;
      expect(JSON.parse(JSON.stringify(input))).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        MaxSize: 5,
      });
    });

    it('should say in plain words that a number cannot be read', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group()] });
      autoScalingMock.on(UpdateAutoScalingGroupCommand).rejects(
        new AutoScalingServiceException({
          name: 'MalformedInput',
          message: 'Unknown',
          $fault: 'client',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/settings`, 'PUT', {
        defaultCooldown: 99_999_999_999,
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: { code: 'MalformedInput', message: expect.stringMatching(/enter a smaller one/) },
        },
      });
    });

    it('should update the size and delete the root volumes of the scaled-in instance', async () => {
      // Arrange
      const staying = {
        ...ec2Instance(INSTANCE_ID, 'running'),
        BlockDeviceMappings: [
          { DeviceName: '/dev/xvda', Ebs: { VolumeId: 'vol-kept', DeleteOnTermination: true } },
        ],
      };
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group()] });
      autoScalingMock.on(UpdateAutoScalingGroupCommand).resolves({});
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(reservationsOf(staying, ec2Instance(OTHER_INSTANCE_ID, 'running')))
        .resolvesOnce(reservationsOf(staying, ec2Instance(OTHER_INSTANCE_ID, 'shutting-down')))
        .resolves(reservationsOf(ec2Instance(OTHER_INSTANCE_ID, 'terminated')));
      ec2Mock
        .on(DescribeVolumesCommand)
        .resolvesOnce({ Volumes: [{ VolumeId: ROOT_VOLUME_ID, State: 'in-use' }] })
        .resolves({ Volumes: [{ VolumeId: ROOT_VOLUME_ID, State: 'available' }] });
      ec2Mock.on(DetachVolumeCommand).resolves({});
      ec2Mock.on(DeleteVolumeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'PATCH', scaleIn);

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(UpdateAutoScalingGroupCommand)[0]?.args[0].input).toEqual(
        { AutoScalingGroupName: GROUP_NAME, MinSize: 0, MaxSize: 2, DesiredCapacity: 1 },
      );
      expect(ec2Mock.commandCalls(TerminateInstancesCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand).map((call) => call.args[0].input)).toEqual([
        { VolumeId: ROOT_VOLUME_ID },
      ]);
    });

    it.each([
      ['a termination hook holds', 'Terminating:Wait', 'running'],
      ['the warm pool takes back', undefined, 'stopped'],
    ])('should leave alone an instance that %s', async (_reason, lifecycleState, ec2State) => {
      // Arrange
      const [staying, leaving] = group().Instances ?? [];
      const held = lifecycleState && leaving && { ...leaving, LifecycleState: lifecycleState };
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolvesOnce({ AutoScalingGroups: [group()] })
        .resolves({
          AutoScalingGroups: [
            group({
              DesiredCapacity: 1,
              Instances: [staying, held].flatMap((instance) =>
                instance ? [instance as AutoScalingInstance] : [],
              ),
            }),
          ],
        });
      autoScalingMock.on(UpdateAutoScalingGroupCommand).resolves({});
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(
          reservationsOf(
            ec2Instance(INSTANCE_ID, 'running'),
            ec2Instance(OTHER_INSTANCE_ID, 'running'),
          ),
        )
        .resolves(
          reservationsOf(
            ec2Instance(INSTANCE_ID, 'running'),
            ec2Instance(OTHER_INSTANCE_ID, ec2State),
          ),
        );
      ec2Mock.on(TerminateInstancesCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'PATCH', scaleIn);

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(TerminateInstancesCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(DetachVolumeCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand)).toHaveLength(0);
    });

    it('should touch no instance when the group grows', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group()] });
      autoScalingMock.on(UpdateAutoScalingGroupCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'PATCH', {
        minSize: 1,
        maxSize: 3,
        desiredCapacity: 3,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(TerminateInstancesCommand)).toHaveLength(0);
    });
  });

  describe('DELETE /:autoScalingGroupName', () => {
    it('should force delete the group and remove its instances root volumes', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: group().Instances?.slice(0, 1) })] });
      autoScalingMock.on(DeleteAutoScalingGroupCommand).resolves({});
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(reservationsOf(ec2Instance(INSTANCE_ID, 'running')))
        .resolvesOnce(reservationsOf(ec2Instance(INSTANCE_ID, 'shutting-down')))
        .resolves(reservationsOf(ec2Instance(INSTANCE_ID, 'terminated')));
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [{ VolumeId: ROOT_VOLUME_ID, State: 'available' }],
      });
      ec2Mock.on(DeleteVolumeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(DeleteAutoScalingGroupCommand)[0]?.args[0].input).toEqual(
        { AutoScalingGroupName: GROUP_NAME, ForceDelete: true },
      );
      expect(ec2Mock.commandCalls(TerminateInstancesCommand)).toHaveLength(0);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand).map((call) => call.args[0].input)).toEqual([
        { VolumeId: ROOT_VOLUME_ID },
      ]);
    });

    it.each([
      ['the group', false],
      ['its warm pool', true],
    ])('should keep a Multi-Attach volume of %s that others use', async (_, isInPool) => {
      // Arrange
      const members = group().Instances?.slice(0, 1);
      const outsideId = 'i-0000000000000000f';
      const device = '/dev/sdf';
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: isInPool ? [] : members })] });
      autoScalingMock.on(DescribeWarmPoolCommand).resolves({ Instances: isInPool ? members : [] });
      autoScalingMock.on(DeleteAutoScalingGroupCommand).resolves({});
      ec2Mock
        .on(DescribeInstancesCommand)
        .resolvesOnce(reservationsOf(ec2Instance(outsideId, 'running')))
        .resolves(reservationsOf(ec2Instance(INSTANCE_ID, 'terminated')));
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [
          {
            VolumeId: 'vol-0000000000000000f',
            State: 'in-use',
            Attachments: [
              { InstanceId: INSTANCE_ID, Device: device, DeleteOnTermination: true },
              { InstanceId: outsideId, Device: device, DeleteOnTermination: true },
            ],
          },
        ],
      });
      ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(
        ec2Mock.commandCalls(ModifyInstanceAttributeCommand).map((call) => call.args[0].input),
      ).toEqual([
        {
          InstanceId: INSTANCE_ID,
          BlockDeviceMappings: [{ DeviceName: device, Ebs: { DeleteOnTermination: false } }],
        },
      ]);
      expect(ec2Mock.commandCalls(DeleteVolumeCommand)).toHaveLength(0);
    });

    it('should delete an empty group without terminating anything', async () => {
      // Arrange
      autoScalingMock
        .on(DescribeAutoScalingGroupsCommand)
        .resolves({ AutoScalingGroups: [group({ Instances: [] })] });
      autoScalingMock.on(DeleteAutoScalingGroupCommand).resolves({});

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}`, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(ec2Mock.commandCalls(TerminateInstancesCommand)).toHaveLength(0);
    });
  });

  describe('activities and policies', () => {
    it('should list the scaling activities', async () => {
      // Arrange
      autoScalingMock.on(DescribeScalingActivitiesCommand).resolves({
        Activities: [
          {
            ActivityId: 'a-1',
            AutoScalingGroupName: GROUP_NAME,
            StatusCode: 'Successful',
            Description: `Launching a new EC2 instance: ${INSTANCE_ID}`,
            Cause: 'an Auto Scaling group was created',
            Progress: 100,
            StartTime: CREATED,
            EndTime: CREATED,
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/activities`);

      // Assert
      expect(response.body).toEqual({
        activities: [
          {
            activityId: 'a-1',
            statusCode: 'Successful',
            statusMessage: null,
            description: `Launching a new EC2 instance: ${INSTANCE_ID}`,
            cause: 'an Auto Scaling group was created',
            progress: 100,
            startTime: CREATED.toISOString(),
            endTime: CREATED.toISOString(),
          },
        ],
      });
    });

    it('should list the policies with their target tracking settings', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({
        ScalingPolicies: [
          {
            PolicyName: 'cpu50',
            PolicyARN: 'arn:policy',
            PolicyType: 'TargetTrackingScaling',
            Enabled: true,
            TargetTrackingConfiguration: {
              PredefinedMetricSpecification: { PredefinedMetricType: 'ASGAverageCPUUtilization' },
              TargetValue: 50,
              DisableScaleIn: false,
            },
            Alarms: [{ AlarmName: 'TargetTracking-high', AlarmARN: 'arn:alarm' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`);

      // Assert
      expect(response.body).toEqual({
        policies: [
          {
            policyName: 'cpu50',
            policyArn: 'arn:policy',
            policyType: 'TargetTrackingScaling',
            enabled: true,
            estimatedInstanceWarmup: null,
            targetTracking: {
              metricType: 'ASGAverageCPUUtilization',
              resourceLabel: null,
              targetValue: 50,
              disableScaleIn: false,
              customizedMetric: false,
            },
            predictive: null,
            adjustmentType: null,
            scalingAdjustment: null,
            minAdjustmentMagnitude: null,
            metricAggregationType: null,
            steps: [],
            cooldown: null,
            alarmNames: ['TargetTracking-high'],
          },
        ],
      });
    });

    it('should refuse the request count metric for a target group without an ALB', async () => {
      // Arrange
      autoScalingMock.on(DescribePoliciesCommand).resolves({ ScalingPolicies: [] });
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({
        TargetGroups: [
          { TargetGroupArn: TARGET_GROUP_ARN, TargetGroupName: 'tg', LoadBalancerArns: [] },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/policies`, 'POST', {
        policyType: 'TargetTrackingScaling',
        policyName: 'requests',
        metricType: 'ALBRequestCountPerTarget',
        targetValue: 100,
        disableScaleIn: false,
        targetGroupArn: TARGET_GROUP_ARN,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'ValidationError',
          message: 'The target group tg is not used by an Application Load Balancer.',
        },
      });
      expect(autoScalingMock.commandCalls(PutScalingPolicyCommand)).toHaveLength(0);
    });
  });

  describe('lookups', () => {
    it('should list the launch templates and the versions newest first', async () => {
      // Arrange
      ec2Mock.on(DescribeLaunchTemplatesCommand).resolves({
        LaunchTemplates: [
          {
            LaunchTemplateId: TEMPLATE_ID,
            LaunchTemplateName: 'lc-ec2-asg-lt',
            DefaultVersionNumber: 1,
            LatestVersionNumber: 2,
            CreateTime: CREATED,
          },
        ],
      });
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
        LaunchTemplateVersions: [
          { LaunchTemplateId: TEMPLATE_ID, VersionNumber: 1, DefaultVersion: true },
          {
            LaunchTemplateId: TEMPLATE_ID,
            VersionNumber: 2,
            DefaultVersion: false,
            VersionDescription: 'spot',
            LaunchTemplateData: {
              ImageId: 'ami-0000000000000004c',
              InstanceType: 't3.micro',
              KeyName: 'key',
              SecurityGroupIds: ['sg-1'],
              NetworkInterfaces: [{ Groups: ['sg-1', 'sg-2'] }],
              InstanceMarketOptions: { MarketType: 'spot' },
            },
          },
        ],
      });

      // Act
      const templates = await callRoutes(routes, '/options/launch-templates');
      const versions = await callRoutes(
        routes,
        `/options/launch-templates/${TEMPLATE_ID}/versions`,
      );

      // Assert
      expect(templates.body).toEqual({
        launchTemplates: [
          {
            launchTemplateId: TEMPLATE_ID,
            launchTemplateName: 'lc-ec2-asg-lt',
            defaultVersionNumber: 1,
            latestVersionNumber: 2,
            createTime: CREATED.toISOString(),
          },
        ],
      });
      expect(versions.body).toEqual({
        versions: [
          expect.objectContaining({
            versionNumber: 2,
            versionDescription: 'spot',
            imageId: 'ami-0000000000000004c',
            securityGroupIds: ['sg-1', 'sg-2'],
            requestSpotInstances: true,
          }),
          expect.objectContaining({ versionNumber: 1, defaultVersion: true, imageId: null }),
        ],
      });
    });

    it('should list the target groups with their load balancer types', async () => {
      // Arrange
      elbv2Mock.on(DescribeTargetGroupsCommand).resolves({
        TargetGroups: [
          {
            TargetGroupArn: TARGET_GROUP_ARN,
            TargetGroupName: 'lc-ec2-asg-tg',
            Protocol: 'HTTP',
            Port: 80,
            TargetType: 'instance',
            VpcId: 'vpc-00000000000000001',
            LoadBalancerArns: [LOAD_BALANCER_ARN],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/options/target-groups');

      // Assert
      expect(response.body).toEqual({
        targetGroups: [
          {
            targetGroupArn: TARGET_GROUP_ARN,
            targetGroupName: 'lc-ec2-asg-tg',
            protocol: 'HTTP',
            port: 80,
            targetType: 'instance',
            vpcId: 'vpc-00000000000000001',
            loadBalancers: [
              {
                loadBalancerArn: LOAD_BALANCER_ARN,
                loadBalancerName: 'lc-ec2-asg-alb',
                type: 'application',
              },
            ],
          },
        ],
      });
    });

    it('should refuse a malformed launch template ID', async () => {
      // Act
      const response = await callRoutes(routes, '/options/launch-templates/bogus/versions');

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('albResourceLabel', () => {
    it('should give no label for a load balancer ARN of another shape', () => {
      expect(albResourceLabel('arn:aws:other', TARGET_GROUP_ARN)).toBeNull();
    });
  });
});
