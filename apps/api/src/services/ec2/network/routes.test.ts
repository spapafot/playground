import {
  DescribeAvailabilityZonesCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  DescribeVpcsCommand,
  EC2Client,
  GetSecurityGroupsForVpcCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createNetworkRoutes } from './routes.js';

const VPC_ID = 'vpc-00000000000000001';

const ec2Mock = mockClient(EC2Client);
const routes = createNetworkRoutes(createTestContext());

function subnet(subnetId: string, availabilityZone: string) {
  return {
    SubnetId: subnetId,
    VpcId: VPC_ID,
    AvailabilityZone: availabilityZone,
    AvailabilityZoneId: `use1-az${availabilityZone.at(-1)}`,
    CidrBlock: '172.31.0.0/20',
    AvailableIpAddressCount: 4091,
    DefaultForAz: true,
    MapPublicIpOnLaunch: true,
    State: 'available' as const,
    Tags: [],
  };
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 network routes', () => {
  describe('GET /vpcs', () => {
    it('should answer every VPC with its Name tag in camelCase', async () => {
      // Arrange
      ec2Mock.on(DescribeVpcsCommand).resolves({
        Vpcs: [
          {
            VpcId: VPC_ID,
            CidrBlock: '172.31.0.0/16',
            IsDefault: true,
            State: 'available',
            Tags: [{ Key: 'Name', Value: 'main' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/vpcs');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          vpcs: [
            {
              vpcId: VPC_ID,
              name: 'main',
              cidrBlock: '172.31.0.0/16',
              isDefault: true,
              state: 'available',
            },
          ],
        },
      });
    });

    it('should follow the next token through every page', async () => {
      // Arrange
      ec2Mock
        .on(DescribeVpcsCommand)
        .resolvesOnce({ Vpcs: [{ VpcId: 'vpc-1' }], NextToken: 'page-2' })
        .resolvesOnce({ Vpcs: [{ VpcId: 'vpc-2' }] });

      // Act
      const response = await callRoutes(routes, '/vpcs');

      // Assert
      const { vpcs } = response.body as { vpcs: Array<{ vpcId: string; name: string | null }> };
      expect(vpcs.map((vpc) => vpc.vpcId)).toEqual(['vpc-1', 'vpc-2']);
      expect(vpcs[0]?.name).toBeNull();
    });
  });

  describe('GET /subnets', () => {
    it('should filter by VPC and sort the subnets by Availability Zone', async () => {
      // Arrange
      ec2Mock.on(DescribeSubnetsCommand).resolves({
        Subnets: [
          subnet('subnet-c', 'us-east-1c'),
          {
            ...subnet('subnet-a', 'us-east-1a'),
            Ipv6CidrBlockAssociationSet: [
              {
                Ipv6CidrBlock: '2001:db8:0:0::/64',
                Ipv6CidrBlockState: { State: 'disassociated' },
              },
              {
                Ipv6CidrBlock: '2001:db8:0:1::/64',
                Ipv6CidrBlockState: { State: 'associated' },
              },
            ],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/subnets?vpcId=${VPC_ID}`);

      // Assert
      const { subnets } = response.body as { subnets: Array<Record<string, unknown>> };
      expect(subnets.map((item) => item.subnetId)).toEqual(['subnet-a', 'subnet-c']);
      expect(subnets[0]).toEqual({
        subnetId: 'subnet-a',
        name: null,
        vpcId: VPC_ID,
        availabilityZone: 'us-east-1a',
        availabilityZoneId: 'use1-aza',
        cidrBlock: '172.31.0.0/20',
        ipv6CidrBlock: '2001:db8:0:1::/64',
        availableIpAddressCount: 4091,
        defaultForAz: true,
        mapPublicIpOnLaunch: true,
        state: 'available',
      });
      expect(ec2Mock.commandCalls(DescribeSubnetsCommand)[0]?.args[0].input.Filters).toEqual([
        { Name: 'vpc-id', Values: [VPC_ID] },
      ]);
    });

    it('should list every subnet without a VPC filter', async () => {
      // Arrange
      ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [] });

      // Act
      await callRoutes(routes, '/subnets');

      // Assert
      expect(
        ec2Mock.commandCalls(DescribeSubnetsCommand)[0]?.args[0].input.Filters,
      ).toBeUndefined();
    });

    it('should reject a VPC ID that is not one', async () => {
      // Act
      const response = await callRoutes(routes, '/subnets?vpcId=default');

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(ec2Mock.commandCalls(DescribeSubnetsCommand)).toHaveLength(0);
    });
  });

  describe('GET /availability-zones', () => {
    it('should answer the zones under a plural key', async () => {
      // Arrange
      ec2Mock.on(DescribeAvailabilityZonesCommand).resolves({
        AvailabilityZones: [
          {
            ZoneName: 'us-east-1a',
            ZoneId: 'use1-az1',
            ZoneType: 'availability-zone',
            State: 'available',
            RegionName: 'us-east-1',
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/availability-zones');

      // Assert
      expect(response.body).toEqual({
        availabilityZones: [
          {
            zoneName: 'us-east-1a',
            zoneId: 'use1-az1',
            zoneType: 'availability-zone',
            state: 'available',
            regionName: 'us-east-1',
          },
        ],
      });
    });
  });

  describe('GET /security-groups', () => {
    it('should answer the groups of the VPC and those associated with it', async () => {
      // Arrange
      ec2Mock.on(GetSecurityGroupsForVpcCommand).resolves({
        SecurityGroupForVpcs: [
          {
            GroupId: 'sg-0000000000000000d',
            GroupName: 'default',
            Description: 'default VPC security group',
            PrimaryVpcId: VPC_ID,
          },
          {
            GroupId: 'sg-0000000000000000e',
            GroupName: 'shared',
            Description: 'Shared group',
            PrimaryVpcId: 'vpc-00000000000000002',
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, `/security-groups?vpcId=${VPC_ID}`);

      // Assert
      expect(response.body).toEqual({
        securityGroups: [
          {
            groupId: 'sg-0000000000000000d',
            groupName: 'default',
            description: 'default VPC security group',
            vpcId: VPC_ID,
          },
          {
            groupId: 'sg-0000000000000000e',
            groupName: 'shared',
            description: 'Shared group',
            vpcId: 'vpc-00000000000000002',
          },
        ],
      });
      expect(ec2Mock.commandCalls(GetSecurityGroupsForVpcCommand)[0]?.args[0].input.VpcId).toBe(
        VPC_ID,
      );
    });

    it('should answer the lookup fields of every group without a VPC', async () => {
      // Arrange
      ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
        SecurityGroups: [
          {
            GroupId: 'sg-0000000000000000d',
            GroupName: 'default',
            Description: 'default VPC security group',
            VpcId: VPC_ID,
            IpPermissions: [{ IpProtocol: '-1' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/security-groups');

      // Assert
      expect(response.body).toEqual({
        securityGroups: [
          {
            groupId: 'sg-0000000000000000d',
            groupName: 'default',
            description: 'default VPC security group',
            vpcId: VPC_ID,
          },
        ],
      });
    });
  });
});
