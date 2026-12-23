import {
  DescribeAddressesCommand,
  DescribeCustomerGatewaysCommand,
  DescribeVpnConnectionsCommand,
  DescribeVpnGatewaysCommand,
  DescribeDhcpOptionsCommand,
  DescribeEgressOnlyInternetGatewaysCommand,
  DescribeInstanceConnectEndpointsCommand,
  DescribeInstancesCommand,
  DescribeInternetGatewaysCommand,
  DescribeNatGatewaysCommand,
  DescribeNetworkAclsCommand,
  DescribeRouteTablesCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  DescribeVpcEndpointsCommand,
  DescribeVpcEndpointServiceConfigurationsCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpcsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createDashboardRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/dashboard', () => {
  it('should count each resource type the dashboard links to', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [{ VpcId: 'vpc-1' }, { VpcId: 'vpc-2' }] });
    ec2Mock.on(DescribeSubnetsCommand).resolves({
      Subnets: [{ SubnetId: 'subnet-1' }, { SubnetId: 'subnet-2' }, { SubnetId: 'subnet-3' }],
    });
    ec2Mock.on(DescribeRouteTablesCommand).resolves({ RouteTables: [{ RouteTableId: 'rtb-1' }] });
    ec2Mock
      .on(DescribeInternetGatewaysCommand)
      .resolves({ InternetGateways: [{ InternetGatewayId: 'igw-1' }] });
    ec2Mock.on(DescribeEgressOnlyInternetGatewaysCommand).resolves({
      EgressOnlyInternetGateways: [
        { EgressOnlyInternetGatewayId: 'eigw-1' },
        { EgressOnlyInternetGatewayId: 'eigw-2' },
      ],
    });
    ec2Mock.on(DescribeVpcPeeringConnectionsCommand).resolves({
      VpcPeeringConnections: [
        { VpcPeeringConnectionId: 'pcx-1', Status: { Code: 'active' } },
        { VpcPeeringConnectionId: 'pcx-2', Status: { Code: 'deleted' } },
      ],
    });
    ec2Mock.on(DescribeDhcpOptionsCommand).resolves({ DhcpOptions: [{ DhcpOptionsId: 'dopt-1' }] });
    ec2Mock.on(DescribeAddressesCommand).resolves({ Addresses: [] });
    ec2Mock.on(DescribeNatGatewaysCommand).resolves({
      NatGateways: [
        { NatGatewayId: 'nat-1', State: 'available' },
        { NatGatewayId: 'nat-2', State: 'deleted' },
      ],
    });
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [{ VpcEndpointId: 'vpce-1' }, { VpcEndpointId: 'vpce-2' }],
    });
    ec2Mock.on(DescribeInstanceConnectEndpointsCommand).resolves({
      InstanceConnectEndpoints: [
        { InstanceConnectEndpointId: 'eice-1', State: 'create-complete' },
        { InstanceConnectEndpointId: 'eice-2', State: 'delete-complete' },
      ],
    });
    ec2Mock
      .on(DescribeVpcEndpointServiceConfigurationsCommand)
      .resolves({ ServiceConfigurations: [{ ServiceId: 'vpce-svc-1' }] });
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({ NetworkAcls: [{ NetworkAclId: 'acl-1' }] });
    ec2Mock
      .on(DescribeSecurityGroupsCommand)
      .resolves({ SecurityGroups: [{ GroupId: 'sg-1' }, { GroupId: 'sg-2' }] });
    ec2Mock.on(DescribeCustomerGatewaysCommand).resolves({
      CustomerGateways: [
        { CustomerGatewayId: 'cgw-1', State: 'available' },
        { CustomerGatewayId: 'cgw-2', State: 'deleted' },
      ],
    });
    ec2Mock.on(DescribeVpnConnectionsCommand).resolves({
      VpnConnections: [
        { VpnConnectionId: 'vpn-1', State: 'available' },
        { VpnConnectionId: 'vpn-2', State: 'deleted' },
      ],
    });
    ec2Mock.on(DescribeVpnGatewaysCommand).resolves({
      VpnGateways: [{ VpnGatewayId: 'vgw-1', State: 'available' }],
    });
    ec2Mock.on(DescribeInstancesCommand).resolves({
      Reservations: [{ Instances: [{ InstanceId: 'i-1' }, { InstanceId: 'i-2' }] }],
    });

    // Act
    const response = await callRoutes(createDashboardRoutes(createTestContext()), '/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        resources: {
          vpcs: 2,
          subnets: 3,
          routeTables: 1,
          internetGateways: 1,
          egressOnlyInternetGateways: 2,
          dhcpOptionSets: 1,
          elasticIps: 0,
          natGateways: 1,
          endpoints: 2,
          instanceConnectEndpoints: 1,
          endpointServices: 1,
          peeringConnections: 1,
          networkAcls: 1,
          securityGroups: 2,
          customerGateways: 1,
          virtualPrivateGateways: 1,
          vpnConnections: 1,
          runningInstances: 2,
        },
      },
    });
  });

  it('should count only running instances', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    ec2Mock.on(DescribeInstancesCommand).resolves({ Reservations: [] });

    // Act
    await callRoutes(createDashboardRoutes(createTestContext()), '/');

    // Assert
    const [call] = ec2Mock.commandCalls(DescribeInstancesCommand);
    expect(call?.args[0].input.Filters).toEqual([
      { Name: 'instance-state-name', Values: ['running'] },
    ]);
  });
});
