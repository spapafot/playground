import {
  CreateVpcCommand,
  CreateVpcEncryptionControlCommand,
  DeleteSecurityGroupCommand,
  DeleteVpcCommand,
  DeleteVpcEncryptionControlCommand,
  DescribeInstancesCommand,
  DescribeInternetGatewaysCommand,
  DescribeNatGatewaysCommand,
  DescribeNetworkAclsCommand,
  DescribeNetworkInterfacesCommand,
  DescribeRouteTablesCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  DescribeVpcAttributeCommand,
  DescribeVpcEncryptionControlsCommand,
  DescribeVpcEndpointsCommand,
  DescribeVpcsCommand,
  EC2Client,
  EC2ServiceException,
  ModifyVpcAttributeCommand,
  ModifyVpcEncryptionControlCommand,
  type Vpc,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createVpcsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0aaa';
const OTHER_VPC_ID = 'vpc-0bbb';

function emulatorError(name: string, message: string, status = 400) {
  return new EC2ServiceException({
    name,
    message,
    $fault: 'client',
    $metadata: { httpStatusCode: status },
  });
}

function vpc(overrides: Partial<Vpc> = {}): Vpc {
  return {
    VpcId: VPC_ID,
    State: 'available',
    CidrBlock: '10.200.0.0/16',
    CidrBlockAssociationSet: [
      { CidrBlock: '10.200.0.0/16', CidrBlockState: { State: 'associated' } },
      { CidrBlock: '10.201.0.0/16', CidrBlockState: { State: 'associated' } },
      { CidrBlock: '10.202.0.0/16', CidrBlockState: { State: 'disassociated' } },
    ],
    Ipv6CidrBlockAssociationSet: [],
    DhcpOptionsId: 'dopt-0aaa',
    InstanceTenancy: 'default',
    IsDefault: false,
    OwnerId: '000000000000',
    BlockPublicAccessStates: { InternetGatewayBlockMode: 'off' },
    Tags: [{ Key: 'Name', Value: 'lc-vpc-a-app' }],
    ...overrides,
  };
}

function mockDetailLookups(attributes = { support: true, hostnames: false, metrics: false }) {
  ec2Mock.on(DescribeRouteTablesCommand).resolves({
    RouteTables: [
      { RouteTableId: 'rtb-0main', VpcId: VPC_ID, Associations: [{ Main: true }], Routes: [] },
    ],
  });
  ec2Mock.on(DescribeNetworkAclsCommand).resolves({
    NetworkAcls: [{ NetworkAclId: 'acl-0aaa', VpcId: VPC_ID, IsDefault: true }],
  });
  ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({ VpcEncryptionControls: [] });
  ec2Mock
    .on(DescribeVpcAttributeCommand, { Attribute: 'enableDnsSupport' })
    .resolves({ EnableDnsSupport: { Value: attributes.support } });
  ec2Mock
    .on(DescribeVpcAttributeCommand, { Attribute: 'enableDnsHostnames' })
    .resolves({ EnableDnsHostnames: { Value: attributes.hostnames } });
  ec2Mock
    .on(DescribeVpcAttributeCommand, { Attribute: 'enableNetworkAddressUsageMetrics' })
    .resolves({ EnableNetworkAddressUsageMetrics: { Value: attributes.metrics } });
}

function commandNames(): string[] {
  return ec2Mock.calls().map((call) => call.args[0].constructor.name);
}

function routes() {
  return createVpcsRoutes(createTestContext());
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/vpcs', () => {
  it('should map every VPC with its main route table, main ACL and encryption control', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({
      Vpcs: [
        vpc({
          Ipv6CidrBlockAssociationSet: [
            {
              Ipv6CidrBlock: '2600:1f00:1:7100::/56',
              Ipv6CidrBlockState: { State: 'associated' },
              NetworkBorderGroup: 'us-east-1',
              IpSource: 'amazon',
            },
          ],
        }),
        vpc({ VpcId: OTHER_VPC_ID, IsDefault: true, Tags: [], CidrBlockAssociationSet: [] }),
      ],
    });
    ec2Mock.on(DescribeRouteTablesCommand).resolves({
      RouteTables: [
        { RouteTableId: 'rtb-0main', VpcId: VPC_ID, Associations: [{ Main: true }] },
        { RouteTableId: 'rtb-0other', VpcId: OTHER_VPC_ID, Associations: [{ Main: true }] },
      ],
    });
    ec2Mock.on(DescribeNetworkAclsCommand).resolves({
      NetworkAcls: [
        { NetworkAclId: 'acl-0custom', VpcId: VPC_ID, IsDefault: false },
        { NetworkAclId: 'acl-0aaa', VpcId: VPC_ID, IsDefault: true },
      ],
    });
    ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({
      VpcEncryptionControls: [
        { VpcId: VPC_ID, VpcEncryptionControlId: 'vec-0aaa', Mode: 'enforce', State: 'available' },
        { VpcId: 'vpc-0gone', VpcEncryptionControlId: 'vec-0gone', State: 'available' },
      ],
    });

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(response.status).toBe(200);
    const { vpcs } = response.body as { vpcs: unknown[] };
    expect(vpcs[0]).toEqual({
      vpcId: VPC_ID,
      name: 'lc-vpc-a-app',
      state: 'available',
      cidrBlock: '10.200.0.0/16',
      ipv4CidrBlocks: ['10.200.0.0/16', '10.201.0.0/16'],
      ipv6CidrBlocks: [
        { cidrBlock: '2600:1f00:1:7100::/56', networkBorderGroup: 'us-east-1', pool: 'Amazon' },
      ],
      dhcpOptionsId: 'dopt-0aaa',
      mainRouteTableId: 'rtb-0main',
      mainNetworkAclId: 'acl-0aaa',
      tenancy: 'default',
      isDefault: false,
      ownerId: '000000000000',
      blockPublicAccess: 'off',
      encryptionControl: { id: 'vec-0aaa', mode: 'enforce', state: 'available' },
      tags: [{ key: 'Name', value: 'lc-vpc-a-app' }],
    });
    expect(vpcs[1]).toMatchObject({
      vpcId: OTHER_VPC_ID,
      name: null,
      isDefault: true,
      mainRouteTableId: 'rtb-0other',
      mainNetworkAclId: null,
      encryptionControl: null,
    });
  });

  it('should read route tables, ACLs and encryption controls once for all VPCs', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({
      Vpcs: [vpc(), vpc({ VpcId: OTHER_VPC_ID }), vpc({ VpcId: 'vpc-0ccc' })],
    });
    ec2Mock.onAnyCommand().resolves({});

    // Act
    await callRoutes(routes(), '/');

    // Assert
    expect(ec2Mock.commandCalls(DescribeRouteTablesCommand)).toHaveLength(1);
    expect(ec2Mock.commandCalls(DescribeNetworkAclsCommand)).toHaveLength(1);
    expect(ec2Mock.commandCalls(DescribeVpcEncryptionControlsCommand)).toHaveLength(1);
  });

  it('should skip encryption controls that are deleted', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    ec2Mock.on(DescribeVpcEncryptionControlsCommand).resolves({
      VpcEncryptionControls: [
        { VpcId: VPC_ID, VpcEncryptionControlId: 'vec-0a', State: 'deleted' },
      ],
    });

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(
      (response.body as { vpcs: Array<{ encryptionControl: unknown }> }).vpcs[0],
    ).toMatchObject({ encryptionControl: null });
  });
});

describe('GET /api/vpc/vpcs/:vpcId', () => {
  it('should add the DNS and Network Address Usage metrics settings', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    mockDetailLookups({ support: true, hostnames: true, metrics: false });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`);

    // Assert
    expect(response.status).toBe(200);
    expect((response.body as { vpc: unknown }).vpc).toMatchObject({
      vpcId: VPC_ID,
      mainRouteTableId: 'rtb-0main',
      mainNetworkAclId: 'acl-0aaa',
      dnsResolution: true,
      dnsHostnames: true,
      networkAddressUsageMetrics: false,
    });
    expect(ec2Mock.commandCalls(DescribeVpcEncryptionControlsCommand)[0]?.args[0].input).toEqual({
      VpcIds: [VPC_ID],
    });
  });

  it('should answer 404 when the VPC does not exist', async () => {
    // Arrange
    ec2Mock
      .on(DescribeVpcsCommand)
      .rejects(emulatorError('InvalidVpcID.NotFound', "The vpc ID 'vpc-0aaa' does not exist"));

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`);

    // Assert
    expect(response).toEqual({
      status: 404,
      body: {
        error: { code: 'InvalidVpcID.NotFound', message: "The vpc ID 'vpc-0aaa' does not exist" },
      },
    });
  });

  it('should answer 400 for an ID that is not a VPC ID', async () => {
    // Act
    const response = await callRoutes(routes(), '/subnet-0aaa');

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('POST /api/vpc/vpcs', () => {
  function mockCreatedVpc() {
    ec2Mock.on(CreateVpcCommand).resolves({ Vpc: vpc({ State: 'pending' }) });
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    mockDetailLookups();
  }

  it('should create the VPC with its Name and tags, IPv6 block and tenancy', async () => {
    // Arrange
    mockCreatedVpc();

    // Act
    const response = await callRoutes(routes(), '/', 'POST', {
      name: 'lc-vpc-a-app',
      cidrBlock: '10.200.0.0/16',
      amazonProvidedIpv6CidrBlock: true,
      tenancy: 'dedicated',
      tags: [{ key: 'team', value: 'web' }],
    });

    // Assert
    expect(response.status).toBe(201);
    expect((response.body as { vpc: unknown }).vpc).toMatchObject({ vpcId: VPC_ID });
    expect(ec2Mock.commandCalls(CreateVpcCommand)[0]?.args[0].input).toEqual({
      CidrBlock: '10.200.0.0/16',
      AmazonProvidedIpv6CidrBlock: true,
      InstanceTenancy: 'dedicated',
      TagSpecifications: [
        {
          ResourceType: 'vpc',
          Tags: [
            { Key: 'Name', Value: 'lc-vpc-a-app' },
            { Key: 'team', Value: 'web' },
          ],
        },
      ],
    });
    expect(ec2Mock.commandCalls(CreateVpcEncryptionControlCommand)).toHaveLength(0);
  });

  it('should send no tag specification when there are no tags', async () => {
    // Arrange
    mockCreatedVpc();

    // Act
    await callRoutes(routes(), '/', 'POST', { cidrBlock: '10.200.0.0/24' });

    // Assert
    expect(ec2Mock.commandCalls(CreateVpcCommand)[0]?.args[0].input).toEqual({
      CidrBlock: '10.200.0.0/24',
      AmazonProvidedIpv6CidrBlock: undefined,
      InstanceTenancy: 'default',
      TagSpecifications: undefined,
    });
  });

  it('should create a Monitor encryption control', async () => {
    // Arrange
    mockCreatedVpc();
    ec2Mock
      .on(CreateVpcEncryptionControlCommand)
      .resolves({ VpcEncryptionControl: { VpcEncryptionControlId: 'vec-0aaa' } });

    // Act
    await callRoutes(routes(), '/', 'POST', {
      cidrBlock: '10.200.0.0/16',
      encryptionControl: 'monitor',
    });

    // Assert
    expect(ec2Mock.commandCalls(CreateVpcEncryptionControlCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
    });
    expect(ec2Mock.commandCalls(ModifyVpcEncryptionControlCommand)).toHaveLength(0);
  });

  it('should switch the encryption control to Enforce after creating it', async () => {
    // Arrange
    mockCreatedVpc();
    ec2Mock
      .on(CreateVpcEncryptionControlCommand)
      .resolves({ VpcEncryptionControl: { VpcEncryptionControlId: 'vec-0aaa' } });

    // Act
    await callRoutes(routes(), '/', 'POST', {
      cidrBlock: '10.200.0.0/16',
      encryptionControl: 'enforce',
    });

    // Assert
    expect(ec2Mock.commandCalls(ModifyVpcEncryptionControlCommand)[0]?.args[0].input).toEqual({
      VpcEncryptionControlId: 'vec-0aaa',
      Mode: 'enforce',
    });
  });

  it('should delete the VPC again when the encryption control fails', async () => {
    // Arrange
    mockCreatedVpc();
    ec2Mock
      .on(CreateVpcEncryptionControlCommand)
      .rejects(emulatorError('InvalidParameterValue', 'The control could not be created.'));

    // Act
    const response = await callRoutes(routes(), '/', 'POST', {
      cidrBlock: '10.200.0.0/16',
      encryptionControl: 'monitor',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'InvalidParameterValue', message: 'The control could not be created.' },
    });
    expect(ec2Mock.commandCalls(DeleteVpcCommand)[0]?.args[0].input).toEqual({ VpcId: VPC_ID });
  });

  it.each([
    ['a block larger than /16', { cidrBlock: '10.0.0.0/15' }],
    ['a block smaller than /28', { cidrBlock: '10.0.0.0/29' }],
    ['text that is not a block', { cidrBlock: '10.0.0/16' }],
    ['a Name tag in the tags', { cidrBlock: '10.0.0.0/16', tags: [{ key: 'Name', value: 'x' }] }],
    ['an unknown tenancy', { cidrBlock: '10.0.0.0/16', tenancy: 'host' }],
    ['an unknown encryption mode', { cidrBlock: '10.0.0.0/16', encryptionControl: 'audit' }],
  ])('should answer 400 for %s', async (_case, body) => {
    // Act
    const response = await callRoutes(routes(), '/', 'POST', body);

    // Assert
    expect(response.status).toBe(400);
    expect((response.body as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
    expect(ec2Mock.calls()).toHaveLength(0);
  });
});

describe('PATCH /api/vpc/vpcs/:vpcId/settings', () => {
  function modifyCalls() {
    return ec2Mock.commandCalls(ModifyVpcAttributeCommand).map((call) => call.args[0].input);
  }

  it('should turn DNS resolution on before DNS hostnames', async () => {
    // Arrange
    mockDetailLookups({ support: false, hostnames: false, metrics: false });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}/settings`, 'PATCH', {
      dnsResolution: true,
      dnsHostnames: true,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(modifyCalls()).toEqual([
      { VpcId: VPC_ID, EnableDnsSupport: { Value: true } },
      { VpcId: VPC_ID, EnableDnsHostnames: { Value: true } },
    ]);
  });

  it('should turn DNS hostnames off before DNS resolution', async () => {
    // Arrange
    mockDetailLookups({ support: true, hostnames: true, metrics: false });

    // Act
    await callRoutes(routes(), `/${VPC_ID}/settings`, 'PATCH', {
      dnsResolution: false,
      dnsHostnames: false,
    });

    // Assert
    expect(modifyCalls()).toEqual([
      { VpcId: VPC_ID, EnableDnsHostnames: { Value: false } },
      { VpcId: VPC_ID, EnableDnsSupport: { Value: false } },
    ]);
  });

  it('should send one call per changed setting and skip the unchanged ones', async () => {
    // Arrange
    mockDetailLookups({ support: true, hostnames: false, metrics: false });

    // Act
    await callRoutes(routes(), `/${VPC_ID}/settings`, 'PATCH', {
      dnsResolution: true,
      dnsHostnames: false,
      networkAddressUsageMetrics: true,
    });

    // Assert
    expect(modifyCalls()).toEqual([
      { VpcId: VPC_ID, EnableNetworkAddressUsageMetrics: { Value: true } },
    ]);
  });

  it('should answer 400 when DNS hostnames would stay on without DNS resolution', async () => {
    // Arrange
    mockDetailLookups({ support: true, hostnames: true, metrics: false });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}/settings`, 'PATCH', {
      dnsResolution: false,
    });

    // Assert
    expect(response).toEqual({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'DNS hostnames can only be enabled while DNS resolution is enabled.',
        },
      },
    });
    expect(modifyCalls()).toEqual([]);
  });

  it('should answer 400 for an empty body', async () => {
    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}/settings`, 'PATCH', {});

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('GET /api/vpc/vpcs/:vpcId/resource-map', () => {
  it('should map the subnets, route tables and connections with what Delete VPC needs', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    ec2Mock.on(DescribeSubnetsCommand).resolves({
      Subnets: [
        {
          SubnetId: 'subnet-0pub',
          AvailabilityZone: 'us-east-1a',
          AvailabilityZoneId: 'use1-az1',
          CidrBlock: '10.200.0.0/20',
          Tags: [{ Key: 'Name', Value: 'public' }],
        },
        { SubnetId: 'subnet-0priv', AvailabilityZone: 'us-east-1b', CidrBlock: '10.200.128.0/20' },
      ],
    });
    ec2Mock.on(DescribeRouteTablesCommand).resolves({
      RouteTables: [
        {
          RouteTableId: 'rtb-0main',
          VpcId: VPC_ID,
          Associations: [{ Main: true }],
          Routes: [{ GatewayId: 'local' }, { NatGatewayId: 'nat-0aaa' }],
        },
        {
          RouteTableId: 'rtb-0pub',
          VpcId: VPC_ID,
          Tags: [{ Key: 'Name', Value: 'rtb-public' }],
          Associations: [{ SubnetId: 'subnet-0pub' }],
          Routes: [
            { GatewayId: 'local' },
            { GatewayId: 'igw-0aaa' },
            { GatewayId: 'vpce-0aaa', DestinationPrefixListId: 'pl-0aaa' },
          ],
        },
      ],
    });
    ec2Mock.on(DescribeInternetGatewaysCommand).resolves({
      InternetGateways: [{ InternetGatewayId: 'igw-0aaa', Tags: [{ Key: 'Name', Value: 'igw' }] }],
    });
    ec2Mock.on(DescribeNatGatewaysCommand).resolves({
      NatGateways: [
        { NatGatewayId: 'nat-0aaa', State: 'available' },
        { NatGatewayId: 'nat-0old', State: 'deleted' },
      ],
    });
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [
        {
          VpcEndpointId: 'vpce-0aaa',
          State: 'Available',
          ServiceName: 'com.amazonaws.us-east-1.s3',
        },
      ],
    });
    ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
      SecurityGroups: [
        { GroupId: 'sg-0def', GroupName: 'default' },
        { GroupId: 'sg-0web', GroupName: 'web' },
      ],
    });
    ec2Mock.on(DescribeInstancesCommand).resolves({
      Reservations: [
        {
          Instances: [
            { InstanceId: 'i-0run', State: { Name: 'running' } },
            { InstanceId: 'i-0gone', State: { Name: 'terminated' } },
          ],
        },
      ],
    });
    ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
      NetworkInterfaces: [
        { NetworkInterfaceId: 'eni-0inst', Attachment: { InstanceId: 'i-0run' } },
        { NetworkInterfaceId: 'eni-0nat', InterfaceType: 'natGateway' },
        { NetworkInterfaceId: 'eni-0free' },
      ],
    });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}/resource-map`);

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        resourceMap: {
          vpcId: VPC_ID,
          subnets: [
            {
              subnetId: 'subnet-0pub',
              name: 'public',
              availabilityZone: 'us-east-1a',
              availabilityZoneId: 'use1-az1',
              cidrBlock: '10.200.0.0/20',
              routeTableId: 'rtb-0pub',
              explicitRouteTable: true,
            },
            {
              subnetId: 'subnet-0priv',
              name: null,
              availabilityZone: 'us-east-1b',
              availabilityZoneId: null,
              cidrBlock: '10.200.128.0/20',
              routeTableId: 'rtb-0main',
              explicitRouteTable: false,
            },
          ],
          routeTables: [
            {
              routeTableId: 'rtb-0main',
              name: null,
              main: true,
              routeCount: 2,
              connectionIds: ['nat-0aaa'],
            },
            {
              routeTableId: 'rtb-0pub',
              name: 'rtb-public',
              main: false,
              routeCount: 3,
              connectionIds: ['igw-0aaa', 'vpce-0aaa'],
            },
          ],
          connections: [
            {
              id: 'igw-0aaa',
              name: 'igw',
              type: 'internet-gateway',
              state: 'attached',
              serviceName: null,
            },
            {
              id: 'nat-0aaa',
              name: null,
              type: 'nat-gateway',
              state: 'available',
              serviceName: null,
            },
            {
              id: 'vpce-0aaa',
              name: null,
              type: 'vpc-endpoint',
              state: 'Available',
              serviceName: 'com.amazonaws.us-east-1.s3',
            },
          ],
          otherResources: { securityGroups: 1, instances: 1, networkInterfaces: 1 },
        },
      },
    });
    expect(ec2Mock.commandCalls(DescribeNatGatewaysCommand)[0]?.args[0].input).toEqual({
      Filter: [{ Name: 'vpc-id', Values: [VPC_ID] }],
    });
    expect(ec2Mock.commandCalls(DescribeInternetGatewaysCommand)[0]?.args[0].input).toEqual({
      Filters: [{ Name: 'attachment.vpc-id', Values: [VPC_ID] }],
    });
  });

  it('should answer 404 when the VPC does not exist', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [] });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}/resource-map`);

    // Assert
    expect(response.status).toBe(404);
  });
});

describe('DELETE /api/vpc/vpcs/:vpcId', () => {
  it('should refuse the default VPC with DEFAULT_VPC_PROTECTED', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc({ IsDefault: true })] });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`, 'DELETE');

    // Assert
    expect(response).toEqual({
      status: 409,
      body: {
        error: {
          code: 'DEFAULT_VPC_PROTECTED',
          message:
            'Playground does not delete the default VPC: the EC2 launch form and other pages use it.',
        },
      },
    });
    expect(ec2Mock.commandCalls(DeleteVpcCommand)).toHaveLength(0);
  });

  it('should refuse with 409 while instances are in the VPC', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    ec2Mock.on(DescribeInstancesCommand).resolves({
      Reservations: [{ Instances: [{ InstanceId: 'i-0aaa', State: { Name: 'stopped' } }] }],
    });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`, 'DELETE');

    // Assert
    expect(response).toEqual({
      status: 409,
      body: {
        error: {
          code: 'DependencyViolation',
          message: 'Terminate the instances in this VPC first.',
        },
      },
    });
    expect(commandNames()).not.toContain('DeleteVpcCommand');
  });

  it('should refuse with 409 while network interfaces remain', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    ec2Mock
      .on(DescribeNetworkInterfacesCommand)
      .resolves({ NetworkInterfaces: [{ NetworkInterfaceId: 'eni-0aaa' }] });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
    expect((response.body as { error: { message: string } }).error.message).toBe(
      'Delete the network interfaces in this VPC first.',
    );
  });

  it('should delete the resources in the console order and keep the Elastic IPs', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    ec2Mock
      .on(DescribeVpcEndpointsCommand)
      .resolves({ VpcEndpoints: [{ VpcEndpointId: 'vpce-0aaa', State: 'Available' }] });
    ec2Mock
      .on(DescribeNatGatewaysCommand)
      .resolvesOnce({ NatGateways: [{ NatGatewayId: 'nat-0aaa', State: 'available' }] })
      .resolves({ NatGateways: [{ NatGatewayId: 'nat-0aaa', State: 'deleted' }] });
    ec2Mock
      .on(DescribeInternetGatewaysCommand)
      .resolves({ InternetGateways: [{ InternetGatewayId: 'igw-0aaa' }] });
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [{ SubnetId: 'subnet-0aaa' }] });
    ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
      SecurityGroups: [
        { GroupId: 'sg-0def', GroupName: 'default' },
        { GroupId: 'sg-0web', GroupName: 'web' },
      ],
    });
    ec2Mock
      .on(DescribeVpcEncryptionControlsCommand)
      .resolves({ VpcEncryptionControls: [{ VpcEncryptionControlId: 'vec-0aaa', VpcId: VPC_ID }] });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    const mutations = commandNames().filter((name) => !name.startsWith('Describe'));
    expect(mutations).toEqual([
      'DeleteVpcEndpointsCommand',
      'DeleteNatGatewayCommand',
      'DetachInternetGatewayCommand',
      'DeleteInternetGatewayCommand',
      'DeleteSubnetCommand',
      'DeleteSecurityGroupCommand',
      'DeleteVpcEncryptionControlCommand',
      'DeleteVpcCommand',
    ]);
    expect(ec2Mock.commandCalls(DeleteVpcEncryptionControlCommand)[0]?.args[0].input).toEqual({
      VpcEncryptionControlId: 'vec-0aaa',
    });
  });

  it('should retry a security group that another group still references', async () => {
    // Arrange
    ec2Mock.onAnyCommand().resolves({});
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [vpc()] });
    ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
      SecurityGroups: [
        { GroupId: 'sg-0db', GroupName: 'db' },
        { GroupId: 'sg-0web', GroupName: 'web' },
      ],
    });
    ec2Mock
      .on(DeleteSecurityGroupCommand, { GroupId: 'sg-0db' })
      .rejectsOnce(emulatorError('DependencyViolation', 'resource sg-0db has a dependent object'))
      .resolves({});

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(DeleteSecurityGroupCommand).map((call) => call.args[0].input.GroupId),
    ).toEqual(['sg-0db', 'sg-0web', 'sg-0db']);
  });

  it('should answer 404 when the VPC does not exist', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcsCommand).resolves({ Vpcs: [] });

    // Act
    const response = await callRoutes(routes(), `/${VPC_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(404);
  });
});
