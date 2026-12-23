import {
  CreateInstanceConnectEndpointCommand,
  CreateVpcEndpointCommand,
  DeleteInstanceConnectEndpointCommand,
  DeleteVpcEndpointsCommand,
  DescribeInstanceConnectEndpointsCommand,
  DescribeVpcEndpointServicesCommand,
  DescribeVpcEndpointsCommand,
  EC2Client,
  ModifyInstanceConnectEndpointCommand,
  ModifyVpcEndpointCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createEndpointsRoutes } from './routes.js';

const ENDPOINT_ID = 'vpce-0aaa';
const INSTANCE_CONNECT_ID = 'eice-0aaa';
const VPC_ID = 'vpc-0aaa';
const SQS = 'com.amazonaws.us-east-1.sqs';
const POLICY = '{"Statement":[]}';

const ec2Mock = mockClient(EC2Client);
const routes = createEndpointsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/endpoints', () => {
  it('should list VPC endpoints and Instance Connect endpoints together', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [
        {
          VpcEndpointId: ENDPOINT_ID,
          VpcEndpointType: 'Interface',
          VpcId: VPC_ID,
          ServiceName: SQS,
          State: 'Available',
          PolicyDocument: POLICY,
          SubnetIds: ['subnet-0a'],
          Groups: [{ GroupId: 'sg-0a', GroupName: 'default' }],
          IpAddressType: 'ipv4',
          PrivateDnsEnabled: true,
          NetworkInterfaceIds: ['eni-0a'],
          DnsEntries: [{ DnsName: '127.0.0.1' }, { DnsName: '127.0.0.1' }],
          CreationTimestamp: new Date('2026-01-02T03:04:05Z'),
          Tags: [{ Key: 'Name', Value: 'queue' }],
        },
      ],
    });
    ec2Mock.on(DescribeInstanceConnectEndpointsCommand).resolves({
      InstanceConnectEndpoints: [
        {
          InstanceConnectEndpointId: INSTANCE_CONNECT_ID,
          State: 'create-complete',
          VpcId: VPC_ID,
          SubnetId: 'subnet-0a',
          SecurityGroupIds: ['sg-0a'],
          PreserveClientIp: true,
          DnsName: 'eice-0aaa.example',
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, '/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        endpoints: [
          {
            endpointId: ENDPOINT_ID,
            name: 'queue',
            endpointType: 'Interface',
            state: 'Available',
            stateMessage: null,
            serviceName: SQS,
            vpcId: VPC_ID,
            subnetIds: ['subnet-0a'],
            routeTableIds: [],
            securityGroupIds: ['sg-0a'],
            networkInterfaceIds: ['eni-0a'],
            ipAddressType: 'ipv4',
            privateDnsEnabled: true,
            dnsNames: ['127.0.0.1'],
            policyDocument: POLICY,
            preserveClientIp: null,
            createdAt: '2026-01-02T03:04:05.000Z',
            tags: [{ key: 'Name', value: 'queue' }],
          },
          expect.objectContaining({
            endpointId: INSTANCE_CONNECT_ID,
            endpointType: 'InstanceConnect',
            state: 'create-complete',
            serviceName: null,
            subnetIds: ['subnet-0a'],
            preserveClientIp: true,
            dnsNames: ['eice-0aaa.example'],
          }),
        ],
      },
    });
  });
});

describe('GET /api/vpc/endpoints/services', () => {
  it('should list a service once per type it offers', async () => {
    // Arrange
    const detail = { ServiceName: 'com.amazonaws.us-east-1.s3', Owner: 'amazon' };
    ec2Mock
      .on(DescribeVpcEndpointServicesCommand)
      .resolvesOnce({
        ServiceDetails: [
          {
            ...detail,
            ServiceType: [{ ServiceType: 'Gateway' }],
            VpcEndpointPolicySupported: true,
            AvailabilityZones: ['us-east-1a'],
          },
        ],
        NextToken: 'page-2',
      })
      .resolvesOnce({
        ServiceDetails: [
          {
            ...detail,
            ServiceType: [{ ServiceType: 'Interface' }],
            PrivateDnsName: '*.s3.us-east-1.amazonaws.com',
            SupportedIpAddressTypes: ['ipv4', 'ipv6'],
          },
        ],
      });

    // Act
    const response = await callRoutes(routes, '/services');

    // Assert
    const common = { serviceName: detail.ServiceName, owner: 'amazon' };
    expect(response.body).toEqual({
      services: [
        {
          ...common,
          serviceType: 'Gateway',
          hasPrivateDnsName: false,
          supportsPolicy: true,
          supportsIpv6: false,
          availabilityZones: ['us-east-1a'],
        },
        {
          ...common,
          serviceType: 'Interface',
          hasPrivateDnsName: true,
          supportsPolicy: false,
          supportsIpv6: true,
          availabilityZones: [],
        },
      ],
    });
  });

  it('should look one service up by its name', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointServicesCommand).resolves({ ServiceDetails: [] });

    // Act
    await callRoutes(routes, `/services?serviceName=${SQS}`);

    // Assert
    const [call] = ec2Mock.commandCalls(DescribeVpcEndpointServicesCommand);
    expect(call?.args[0].input.ServiceNames).toEqual([SQS]);
  });
});

describe('POST /api/vpc/endpoints', () => {
  it('should create an interface endpoint with a fixed address and the default group', async () => {
    // Arrange
    ec2Mock
      .on(CreateVpcEndpointCommand)
      .resolves({ VpcEndpoint: { VpcEndpointId: ENDPOINT_ID, State: 'Pending' } });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      type: 'Interface',
      name: 'queue',
      vpcId: VPC_ID,
      serviceName: SQS,
      subnets: [{ subnetId: 'subnet-0a', ipv4Address: '10.0.1.50' }, { subnetId: 'subnet-0b' }],
      privateDnsEnabled: true,
      policyDocument: POLICY,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ endpoint: { endpointId: ENDPOINT_ID } });
    expect(ec2Mock.commandCalls(CreateVpcEndpointCommand)[0]?.args[0].input).toEqual({
      VpcEndpointType: 'Interface',
      VpcId: VPC_ID,
      ServiceName: SQS,
      SubnetIds: ['subnet-0a', 'subnet-0b'],
      SubnetConfigurations: [{ SubnetId: 'subnet-0a', Ipv4: '10.0.1.50' }],
      SecurityGroupIds: undefined,
      PrivateDnsEnabled: true,
      IpAddressType: 'ipv4',
      PolicyDocument: POLICY,
      TagSpecifications: [
        { ResourceType: 'vpc-endpoint', Tags: [{ Key: 'Name', Value: 'queue' }] },
      ],
    });
  });

  it('should create an Instance Connect endpoint with its own call', async () => {
    // Arrange
    ec2Mock.on(CreateInstanceConnectEndpointCommand).resolves({
      InstanceConnectEndpoint: { InstanceConnectEndpointId: INSTANCE_CONNECT_ID },
    });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      type: 'InstanceConnect',
      subnetId: 'subnet-0a',
      securityGroupIds: ['sg-0a'],
      preserveClientIp: true,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(ec2Mock.commandCalls(CreateInstanceConnectEndpointCommand)[0]?.args[0].input).toEqual({
      SubnetId: 'subnet-0a',
      SecurityGroupIds: ['sg-0a'],
      PreserveClientIp: true,
      IpAddressType: 'ipv4',
      TagSpecifications: undefined,
    });
  });

  it.each([
    ['an interface endpoint without a subnet', { type: 'Interface', subnets: [] }],
    ['an unknown type', { type: 'Resource' }],
    ['a policy that is not a JSON object', { type: 'Gateway', policyDocument: '[]' }],
  ])('should refuse %s', async (_case, body) => {
    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      vpcId: VPC_ID,
      serviceName: SQS,
      ...body,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('PATCH /api/vpc/endpoints/:endpointId', () => {
  it('should change only the subnets and groups of the edit that still differ', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [
        {
          VpcEndpointId: ENDPOINT_ID,
          SubnetIds: ['subnet-0a', 'subnet-0b', 'subnet-0c'],
          Groups: [{ GroupId: 'sg-0a' }],
          RouteTableIds: ['rtb-0a'],
        },
      ],
    });
    ec2Mock.on(ModifyVpcEndpointCommand).resolves({ Return: true });

    // Act
    const response = await callRoutes(routes, `/${ENDPOINT_ID}`, 'PATCH', {
      // Another page added subnet-0c and removed subnet-0d already
      subnetIds: { add: ['subnet-0b', 'subnet-0e'], remove: ['subnet-0a', 'subnet-0d'] },
      securityGroupIds: { add: ['sg-0b'], remove: [] },
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyVpcEndpointCommand)[0]?.args[0].input).toEqual({
      VpcEndpointId: ENDPOINT_ID,
      AddSubnetIds: ['subnet-0e'],
      RemoveSubnetIds: ['subnet-0a'],
      AddSecurityGroupIds: ['sg-0b'],
    });
  });

  it('should reset the policy for full access', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcEndpointsCommand)
      .resolves({ VpcEndpoints: [{ VpcEndpointId: ENDPOINT_ID }] });
    ec2Mock.on(ModifyVpcEndpointCommand).resolves({ Return: true });

    // Act
    await callRoutes(routes, `/${ENDPOINT_ID}`, 'PATCH', {
      policy: { document: null, previous: null },
    });

    // Assert
    expect(ec2Mock.commandCalls(ModifyVpcEndpointCommand)[0]?.args[0].input).toEqual({
      VpcEndpointId: ENDPOINT_ID,
      ResetPolicy: true,
    });
  });

  it('should answer 409 when the policy changed after the page opened', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [{ VpcEndpointId: ENDPOINT_ID, PolicyDocument: '{"Statement":[]}' }],
    });

    // Act
    const response = await callRoutes(routes, `/${ENDPOINT_ID}`, 'PATCH', {
      policy: { document: null, previous: '{"Statement":[{"Effect":"Allow"}]}' },
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(ModifyVpcEndpointCommand)).toHaveLength(0);
  });

  it('should refuse to remove the last security group', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [{ VpcEndpointId: ENDPOINT_ID, Groups: [{ GroupId: 'sg-0a' }] }],
    });

    // Act
    const response = await callRoutes(routes, `/${ENDPOINT_ID}`, 'PATCH', {
      securityGroupIds: { add: [], remove: ['sg-0a'] },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(ModifyVpcEndpointCommand)).toHaveLength(0);
  });

  it('should refuse to remove the only subnet that is left', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [{ VpcEndpointId: ENDPOINT_ID, SubnetIds: ['subnet-0a'] }],
    });

    // Act: the page still showed subnet-0b, which was removed elsewhere
    const response = await callRoutes(routes, `/${ENDPOINT_ID}`, 'PATCH', {
      subnetIds: { add: [], remove: ['subnet-0a'] },
    });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { message: 'An endpoint needs at least one subnet.' } },
    });
    expect(ec2Mock.commandCalls(ModifyVpcEndpointCommand)).toHaveLength(0);
  });

  it('should keep a group of an Instance Connect endpoint that was added elsewhere', async () => {
    // Arrange
    ec2Mock.on(DescribeInstanceConnectEndpointsCommand).resolves({
      InstanceConnectEndpoints: [
        {
          InstanceConnectEndpointId: INSTANCE_CONNECT_ID,
          SecurityGroupIds: ['sg-0a', 'sg-0e'],
        },
      ],
    });
    ec2Mock.on(ModifyInstanceConnectEndpointCommand).resolves({ Return: true });

    // Act
    await callRoutes(routes, `/${INSTANCE_CONNECT_ID}`, 'PATCH', {
      securityGroupIds: { add: ['sg-0b'], remove: ['sg-0a'] },
    });

    // Assert
    expect(ec2Mock.commandCalls(ModifyInstanceConnectEndpointCommand)[0]?.args[0].input).toEqual({
      InstanceConnectEndpointId: INSTANCE_CONNECT_ID,
      SecurityGroupIds: ['sg-0e', 'sg-0b'],
    });
  });

  it('should change an Instance Connect endpoint with its own call', async () => {
    // Arrange
    ec2Mock.on(ModifyInstanceConnectEndpointCommand).resolves({ Return: true });

    // Act
    const changed = await callRoutes(routes, `/${INSTANCE_CONNECT_ID}`, 'PATCH', {
      preserveClientIp: true,
    });
    const refused = await callRoutes(routes, `/${INSTANCE_CONNECT_ID}`, 'PATCH', {
      policy: { document: null, previous: null },
    });

    // Assert
    expect([changed.status, refused.status]).toEqual([204, 400]);
    expect(ec2Mock.commandCalls(ModifyInstanceConnectEndpointCommand)).toHaveLength(1);
  });

  it('should refuse a change without settings', async () => {
    // Act
    const response = await callRoutes(routes, `/${ENDPOINT_ID}`, 'PATCH', {});

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('DELETE /api/vpc/endpoints/:endpointId', () => {
  it('should answer the failure that EC2 puts in a 200 response', async () => {
    // Arrange
    ec2Mock.on(DeleteVpcEndpointsCommand).resolves({
      Unsuccessful: [
        {
          ResourceId: ENDPOINT_ID,
          Error: { Code: 'InvalidVpcEndpoint.NotFound', Message: 'It does not exist' },
        },
      ],
    });

    // Act
    const response = await callRoutes(routes, `/${ENDPOINT_ID}`, 'DELETE');

    // Assert
    expect(response).toEqual({
      status: 404,
      body: { error: { code: 'InvalidVpcEndpoint.NotFound', message: 'It does not exist' } },
    });
  });

  it('should delete an Instance Connect endpoint with its own call', async () => {
    // Arrange
    ec2Mock.on(DeleteInstanceConnectEndpointCommand).resolves({});

    // Act
    const response = await callRoutes(routes, `/${INSTANCE_CONNECT_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteVpcEndpointsCommand)).toHaveLength(0);
  });
});
