import { AutoScalingClient, DescribeAutoScalingGroupsCommand } from '@aws-sdk/client-auto-scaling';
import {
  DescribeAccountAttributesCommand,
  DescribeAddressesCommand,
  DescribeCapacityReservationsCommand,
  DescribeHostsCommand,
  DescribeInstancesCommand,
  DescribeKeyPairsCommand,
  DescribePlacementGroupsCommand,
  DescribeSecurityGroupsCommand,
  DescribeSnapshotsCommand,
  DescribeVolumesCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  DescribeLoadBalancersCommand as DescribeClassicLoadBalancersCommand,
  ElasticLoadBalancingClient,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createDashboardRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const elbMock = mockClient(ElasticLoadBalancingClient);
const autoScalingMock = mockClient(AutoScalingClient);
const routes = createDashboardRoutes(createTestContext());

function instance(instanceId: string, state: 'running' | 'stopped' | 'terminated' | 'pending') {
  return { InstanceId: instanceId, State: { Name: state } };
}

function mockEmptyAccount(): void {
  ec2Mock.on(DescribeInstancesCommand).resolves({ Reservations: [] });
  ec2Mock.on(DescribeAddressesCommand).resolves({ Addresses: [] });
  ec2Mock.on(DescribeCapacityReservationsCommand).resolves({ CapacityReservations: [] });
  ec2Mock.on(DescribeHostsCommand).resolves({ Hosts: [] });
  ec2Mock.on(DescribeKeyPairsCommand).resolves({ KeyPairs: [] });
  ec2Mock.on(DescribePlacementGroupsCommand).resolves({ PlacementGroups: [] });
  ec2Mock.on(DescribeSecurityGroupsCommand).resolves({ SecurityGroups: [] });
  ec2Mock.on(DescribeSnapshotsCommand).resolves({ Snapshots: [] });
  ec2Mock.on(DescribeVolumesCommand).resolves({ Volumes: [] });
  elbv2Mock.on(DescribeLoadBalancersCommand).resolves({ LoadBalancers: [] });
  elbMock.on(DescribeClassicLoadBalancersCommand).resolves({ LoadBalancerDescriptions: [] });
  autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({ AutoScalingGroups: [] });
}

beforeEach(() => {
  ec2Mock.reset();
  elbv2Mock.reset();
  elbMock.reset();
  autoScalingMock.reset();
});

describe('EC2 dashboard routes', () => {
  describe('GET /', () => {
    it('should count every resource of the Resources widget', async () => {
      // Arrange
      mockEmptyAccount();
      ec2Mock.on(DescribeInstancesCommand).resolves({
        Reservations: [
          { Instances: [instance('i-1', 'running'), instance('i-2', 'stopped')] },
          { Instances: [instance('i-3', 'terminated'), instance('i-4', 'pending')] },
        ],
      });
      ec2Mock
        .on(DescribeAddressesCommand)
        .resolves({ Addresses: [{ AllocationId: 'eipalloc-1' }] });
      ec2Mock.on(DescribeCapacityReservationsCommand).resolves({
        CapacityReservations: [
          { CapacityReservationId: 'cr-1', State: 'active' },
          { CapacityReservationId: 'cr-2', State: 'scheduled' },
          { CapacityReservationId: 'cr-3', State: 'cancelled' },
          { CapacityReservationId: 'cr-4', State: 'expired' },
        ],
      });
      ec2Mock.on(DescribeHostsCommand).resolves({
        Hosts: [
          { HostId: 'h-1', State: 'available' },
          { HostId: 'h-2', State: 'released' },
        ],
      });
      ec2Mock
        .on(DescribeKeyPairsCommand)
        .resolves({ KeyPairs: [{ KeyName: 'one' }, { KeyName: 'two' }] });
      ec2Mock.on(DescribePlacementGroupsCommand).resolves({
        PlacementGroups: [
          { GroupName: 'live', State: 'available' },
          { GroupName: 'gone', State: 'deleted' },
        ],
      });
      ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
        SecurityGroups: [{ GroupId: 'sg-1' }, { GroupId: 'sg-2' }, { GroupId: 'sg-3' }],
      });
      ec2Mock.on(DescribeSnapshotsCommand).resolves({ Snapshots: [{ SnapshotId: 'snap-1' }] });
      ec2Mock.on(DescribeVolumesCommand).resolves({
        Volumes: [{ VolumeId: 'vol-1' }, { VolumeId: 'vol-2' }],
      });
      elbv2Mock.on(DescribeLoadBalancersCommand).resolves({
        LoadBalancers: [{ LoadBalancerName: 'alb' }, { LoadBalancerName: 'nlb' }],
      });
      elbMock
        .on(DescribeClassicLoadBalancersCommand)
        .resolves({ LoadBalancerDescriptions: [{ LoadBalancerName: 'classic' }] });
      autoScalingMock.on(DescribeAutoScalingGroupsCommand).resolves({
        AutoScalingGroups: [
          {
            AutoScalingGroupName: 'web',
            MinSize: 1,
            MaxSize: 2,
            DesiredCapacity: 1,
            DefaultCooldown: 300,
            AvailabilityZones: ['us-east-1a'],
            HealthCheckType: 'EC2',
            CreatedTime: new Date('2026-11-15T10:00:00Z'),
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          resourceCounts: {
            runningInstances: 1,
            instances: 3,
            autoScalingGroups: 1,
            capacityReservations: 2,
            dedicatedHosts: 1,
            elasticIps: 1,
            keyPairs: 2,
            loadBalancers: 3,
            placementGroups: 1,
            securityGroups: 3,
            snapshots: 1,
            volumes: 2,
          },
        },
      });
    });

    it('should count only the snapshots the account owns', async () => {
      // Arrange
      mockEmptyAccount();

      // Act
      await callRoutes(routes, '/');

      // Assert
      expect(ec2Mock.commandCalls(DescribeSnapshotsCommand)[0]?.args[0].input).toEqual({
        OwnerIds: ['self'],
      });
    });

    it('should add up every page of a paged list', async () => {
      // Arrange
      mockEmptyAccount();
      ec2Mock
        .on(DescribeVolumesCommand)
        .resolvesOnce({ Volumes: [{ VolumeId: 'vol-1' }], NextToken: 'next' })
        .resolves({ Volumes: [{ VolumeId: 'vol-2' }, { VolumeId: 'vol-3' }] });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response.body).toMatchObject({ resourceCounts: { volumes: 3 } });
    });
  });

  describe('GET /account-attributes', () => {
    it('should answer the default VPC', async () => {
      // Arrange
      ec2Mock.on(DescribeAccountAttributesCommand).resolves({
        AccountAttributes: [
          { AttributeName: 'max-instances', AttributeValues: [{ AttributeValue: '20' }] },
          {
            AttributeName: 'default-vpc',
            AttributeValues: [{ AttributeValue: 'vpc-00000000000000001' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/account-attributes');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: { accountAttributes: { defaultVpcId: 'vpc-00000000000000001' } },
      });
    });

    it('should answer null when the Region has no default VPC', async () => {
      // Arrange
      ec2Mock.on(DescribeAccountAttributesCommand).resolves({
        AccountAttributes: [
          { AttributeName: 'default-vpc', AttributeValues: [{ AttributeValue: 'none' }] },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/account-attributes');

      // Assert
      expect(response.body).toEqual({ accountAttributes: { defaultVpcId: null } });
    });
  });
});
