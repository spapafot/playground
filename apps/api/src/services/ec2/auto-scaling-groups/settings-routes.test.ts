import {
  AttachLoadBalancerTargetGroupsCommand,
  AutoScalingClient,
  type AutoScalingGroup,
  CreateOrUpdateTagsCommand,
  DeleteTagsCommand,
  DescribeAutoScalingGroupsCommand,
  DescribeNotificationConfigurationsCommand,
  DetachLoadBalancerTargetGroupsCommand,
  DisableMetricsCollectionCommand,
  EnableMetricsCollectionCommand,
  PutNotificationConfigurationCommand,
  ResumeProcessesCommand,
  SuspendProcessesCommand,
  UpdateAutoScalingGroupCommand,
} from '@aws-sdk/client-auto-scaling';
import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { GetTopicAttributesCommand, NotFoundException, SNSClient } from '@aws-sdk/client-sns';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createGroupSettingsRoutes } from './settings-routes.js';

const GROUP_NAME = 'web';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:ops';
const OLD_TARGET_GROUP =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/old/1111111111111111';
const NEW_TARGET_GROUP =
  'arn:aws:elasticloadbalancing:us-east-1:000000000000:targetgroup/new/2222222222222222';

const autoScalingMock = mockClient(AutoScalingClient);
const cloudWatchMock = mockClient(CloudWatchClient);
const snsMock = mockClient(SNSClient);
const routes = createGroupSettingsRoutes(createTestContext());

function stubGroup(overrides: Partial<AutoScalingGroup> = {}): void {
  autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({
    AutoScalingGroups: [
      {
        AutoScalingGroupName: GROUP_NAME,
        MinSize: 0,
        MaxSize: 1,
        DesiredCapacity: 0,
        DefaultCooldown: 300,
        AvailabilityZones: ['us-east-1a'],
        HealthCheckType: 'EC2',
        CreatedTime: new Date(0),
        ...overrides,
      },
    ],
  });
}

beforeEach(() => {
  autoScalingMock.reset();
  cloudWatchMock.reset();
  snsMock.reset();
  autoScalingMock.onAnyCommand().resolves({});
  snsMock.on(GetTopicAttributesCommand).resolves({ Attributes: {} });
});

describe('Auto Scaling settings routes', () => {
  describe('PUT /:autoScalingGroupName/settings', () => {
    it('should attach and detach the changed target groups', async () => {
      // Arrange
      stubGroup({ TargetGroupARNs: [OLD_TARGET_GROUP] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/settings`, 'PUT', {
        subnetIds: ['subnet-0a', 'subnet-0b'],
        targetGroupArns: [NEW_TARGET_GROUP],
        defaultInstanceWarmup: null,
        maxInstanceLifetime: null,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        autoScalingMock.commandCalls(UpdateAutoScalingGroupCommand)[0]?.args[0].input,
      ).toMatchObject({
        VPCZoneIdentifier: 'subnet-0a,subnet-0b',
        DefaultInstanceWarmup: -1,
        MaxInstanceLifetime: 0,
      });
      expect(
        autoScalingMock.commandCalls(AttachLoadBalancerTargetGroupsCommand)[0]?.args[0].input,
      ).toMatchObject({ TargetGroupARNs: [NEW_TARGET_GROUP] });
      expect(
        autoScalingMock.commandCalls(DetachLoadBalancerTargetGroupsCommand)[0]?.args[0].input,
      ).toMatchObject({ TargetGroupARNs: [OLD_TARGET_GROUP] });
    });

    it('should change only the launch template inside a mixed instances policy', async () => {
      // Arrange
      const override = { InstanceType: 't3.micro' as const, WeightedCapacity: '1' };
      const distribution = { OnDemandBaseCapacity: 1, SpotAllocationStrategy: 'lowest-price' };
      stubGroup({
        MixedInstancesPolicy: {
          LaunchTemplate: {
            LaunchTemplateSpecification: {
              LaunchTemplateId: 'lt-1',
              LaunchTemplateName: 'web',
              Version: '1',
            },
            Overrides: [
              { InstanceType: 't3.small', WeightedCapacity: '2' },
              {
                ...override,
                LaunchTemplateSpecification: {
                  LaunchTemplateId: 'lt-3',
                  LaunchTemplateName: 'other',
                  Version: '4',
                },
              },
            ],
          },
          InstancesDistribution: distribution,
        },
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/settings`, 'PUT', {
        launchTemplate: { launchTemplateId: 'lt-00000000000000002', version: '$Latest' },
      });

      // Assert
      expect(response.status).toBe(204);
      const input = autoScalingMock.commandCalls(UpdateAutoScalingGroupCommand)[0]?.args[0].input;
      expect(input?.LaunchTemplate).toBeUndefined();
      expect(input?.MixedInstancesPolicy).toEqual({
        LaunchTemplate: {
          LaunchTemplateSpecification: {
            LaunchTemplateId: 'lt-00000000000000002',
            Version: '$Latest',
          },
          Overrides: [
            { InstanceType: 't3.small', WeightedCapacity: '2' },
            // The API takes the ID or the name of a template, not both
            {
              ...override,
              LaunchTemplateSpecification: { LaunchTemplateId: 'lt-3', Version: '4' },
            },
          ],
        },
        InstancesDistribution: distribution,
      });
    });

    it('should leave the target groups alone when they are not sent', async () => {
      // Arrange
      stubGroup({ TargetGroupARNs: [OLD_TARGET_GROUP] });

      // Act
      await callRoutes(routes, `/${GROUP_NAME}/settings`, 'PUT', { capacityRebalance: true });

      // Assert
      expect(autoScalingMock.commandCalls(DetachLoadBalancerTargetGroupsCommand)).toHaveLength(0);
    });

    it('should refuse a maximum instance lifetime below one day', async () => {
      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/settings`, 'PUT', {
        maxInstanceLifetime: 60,
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('PUT /:autoScalingGroupName/suspended-processes', () => {
    it('should suspend the new processes and resume the ones left out', async () => {
      // Arrange
      stubGroup({ SuspendedProcesses: [{ ProcessName: 'Launch' }, { ProcessName: 'Terminate' }] });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/suspended-processes`, 'PUT', {
        processes: ['Launch', 'AZRebalance'],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(SuspendProcessesCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        ScalingProcesses: ['AZRebalance'],
      });
      expect(autoScalingMock.commandCalls(ResumeProcessesCommand)[0]?.args[0].input).toEqual({
        AutoScalingGroupName: GROUP_NAME,
        ScalingProcesses: ['Terminate'],
      });
    });

    it('should not call AWS without a change, which would touch every process', async () => {
      // Arrange
      stubGroup({ SuspendedProcesses: [{ ProcessName: 'Launch' }] });

      // Act
      await callRoutes(routes, `/${GROUP_NAME}/suspended-processes`, 'PUT', {
        processes: ['Launch'],
      });

      // Assert
      expect(autoScalingMock.commandCalls(SuspendProcessesCommand)).toHaveLength(0);
      expect(autoScalingMock.commandCalls(ResumeProcessesCommand)).toHaveLength(0);
    });
  });

  describe('PUT /:autoScalingGroupName/tags', () => {
    it('should delete the removed tags and set only the changed ones', async () => {
      // Arrange
      stubGroup({
        Tags: [
          { Key: 'same', Value: '1', PropagateAtLaunch: true },
          { Key: 'gone', Value: '1', PropagateAtLaunch: true },
          { Key: 'flag', Value: '1', PropagateAtLaunch: true },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/tags`, 'PUT', {
        tags: [
          { key: 'same', value: '1', propagateAtLaunch: true },
          { key: 'flag', value: '1', propagateAtLaunch: false },
        ],
      });

      // Assert
      expect(response.status).toBe(204);
      expect(autoScalingMock.commandCalls(DeleteTagsCommand)[0]?.args[0].input.Tags).toEqual([
        { ResourceId: GROUP_NAME, ResourceType: 'auto-scaling-group', Key: 'gone' },
      ]);
      expect(
        autoScalingMock.commandCalls(CreateOrUpdateTagsCommand)[0]?.args[0].input.Tags,
      ).toEqual([
        {
          ResourceId: GROUP_NAME,
          ResourceType: 'auto-scaling-group',
          Key: 'flag',
          Value: '1',
          PropagateAtLaunch: false,
        },
      ]);
    });
  });

  describe('group metrics', () => {
    it('should switch the collection on and off', async () => {
      // Act
      const on = await callRoutes(routes, `/${GROUP_NAME}/group-metrics`, 'PUT', { enabled: true });
      const off = await callRoutes(routes, `/${GROUP_NAME}/group-metrics`, 'PUT', {
        enabled: false,
      });

      // Assert
      expect([on.status, off.status]).toEqual([204, 204]);
      expect(
        autoScalingMock.commandCalls(EnableMetricsCollectionCommand)[0]?.args[0].input,
      ).toEqual({ AutoScalingGroupName: GROUP_NAME, Granularity: '1Minute' });
      expect(autoScalingMock.commandCalls(DisableMetricsCollectionCommand)).toHaveLength(1);
    });

    it('should read the metrics of the group by its name', async () => {
      // Arrange
      cloudWatchMock.on(GetMetricDataCommand).resolves({
        MetricDataResults: [
          { Id: 'groupDesiredCapacity', Timestamps: [new Date(60_000)], Values: [2] },
        ],
      });

      // Act
      const response = await callRoutes(
        routes,
        `/${GROUP_NAME}/metrics?startTime=0&endTime=3600000&period=60`,
      );

      // Assert
      const { metrics } = response.body as { metrics: Array<{ id: string; points: unknown[] }> };
      expect(metrics.find((metric) => metric.id === 'groupDesiredCapacity')?.points).toEqual([
        { timestamp: '1970-01-01T00:01:00.000Z', value: 2 },
      ]);
      const query = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
      expect(query?.MetricDataQueries?.[0]?.MetricStat?.Metric).toMatchObject({
        Namespace: 'AWS/AutoScaling',
        Dimensions: [{ Name: 'AutoScalingGroupName', Value: GROUP_NAME }],
      });
    });
  });

  describe('notifications', () => {
    it('should group the events by topic', async () => {
      // Arrange
      autoScalingMock.on(DescribeNotificationConfigurationsCommand).resolves({
        NotificationConfigurations: [
          { TopicARN: TOPIC_ARN, NotificationType: 'autoscaling:EC2_INSTANCE_LAUNCH' },
          { TopicARN: TOPIC_ARN, NotificationType: 'autoscaling:EC2_INSTANCE_TERMINATE' },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/notifications`);

      // Assert
      expect(response.body).toEqual({
        notifications: [
          {
            topicArn: TOPIC_ARN,
            types: ['autoscaling:EC2_INSTANCE_LAUNCH', 'autoscaling:EC2_INSTANCE_TERMINATE'],
          },
        ],
      });
    });

    it('should refuse a topic that does not exist', async () => {
      // Arrange
      snsMock.on(GetTopicAttributesCommand).rejects(
        new NotFoundException({
          message: 'Topic does not exist',
          $metadata: { httpStatusCode: 404 },
        }),
      );

      // Act
      const response = await callRoutes(routes, `/${GROUP_NAME}/notifications`, 'PUT', {
        topicArn: TOPIC_ARN,
        types: ['autoscaling:EC2_INSTANCE_LAUNCH'],
      });

      // Assert
      expect(response.status).toBe(404);
      expect(autoScalingMock.commandCalls(PutNotificationConfigurationCommand)).toHaveLength(0);
    });
  });
});
