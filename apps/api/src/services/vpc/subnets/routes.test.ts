import {
  AssociateRouteTableCommand,
  CreateSubnetCommand,
  DeleteSubnetCommand,
  DescribeClientVpnEndpointsCommand,
  DescribeClientVpnTargetNetworksCommand,
  DescribeRouteServerEndpointsCommand,
  DescribeAvailabilityZonesCommand,
  DescribeNetworkAclsCommand,
  DescribeRouteTablesCommand,
  DescribeSubnetsCommand,
  DescribeTransitGatewayVpcAttachmentsCommand,
  DescribeVpcsCommand,
  DisassociateRouteTableCommand,
  EC2Client,
  ModifySubnetAttributeCommand,
  ReplaceRouteTableAssociationCommand,
  type RouteTable,
  type Subnet,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createSubnetsRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0a';
const SUBNET_ID = 'subnet-0a';
const MAIN_TABLE_ID = 'rtb-0aaa';
const CUSTOM_TABLE_ID = 'rtb-0bbb';
const OTHER_TABLE_ID = 'rtb-0ccc';

const SUBNET: Subnet = {
  SubnetId: SUBNET_ID,
  VpcId: VPC_ID,
  State: 'available',
  CidrBlock: '10.0.1.0/24',
  AvailableIpAddressCount: 251,
  AvailabilityZone: 'us-east-1a',
  AvailabilityZoneId: 'use1-az1',
  DefaultForAz: false,
  MapPublicIpOnLaunch: false,
  AssignIpv6AddressOnCreation: false,
  Ipv6Native: false,
  EnableDns64: false,
  Ipv6CidrBlockAssociationSet: [],
  PrivateDnsNameOptionsOnLaunch: {
    HostnameType: 'ip-name',
    EnableResourceNameDnsARecord: false,
    EnableResourceNameDnsAAAARecord: false,
  },
  BlockPublicAccessStates: { InternetGatewayBlockMode: 'off' },
  SubnetArn: `arn:aws:ec2:us-east-1:000000000000:subnet/${SUBNET_ID}`,
  OwnerId: '000000000000',
  Tags: [{ Key: 'Name', Value: 'app' }],
};

const MAIN_TABLE: RouteTable = {
  RouteTableId: MAIN_TABLE_ID,
  VpcId: VPC_ID,
  Associations: [{ Main: true, RouteTableAssociationId: 'rtbassoc-0main' }],
  Routes: [{ DestinationCidrBlock: '10.0.0.0/16', GatewayId: 'local' }],
};

function customTable(associatedSubnetId?: string): RouteTable {
  return {
    RouteTableId: CUSTOM_TABLE_ID,
    VpcId: VPC_ID,
    Tags: [{ Key: 'Name', Value: 'public' }],
    Associations: associatedSubnetId
      ? [
          {
            Main: false,
            SubnetId: associatedSubnetId,
            RouteTableAssociationId: 'rtbassoc-0custom',
          },
        ]
      : [],
    Routes: [
      { DestinationCidrBlock: '10.0.0.0/16', GatewayId: 'local' },
      { DestinationCidrBlock: '0.0.0.0/0', GatewayId: 'igw-0a' },
    ],
  };
}

const OTHER_TABLE: RouteTable = { RouteTableId: OTHER_TABLE_ID, VpcId: VPC_ID, Associations: [] };

function routes() {
  return createSubnetsRoutes(createTestContext());
}

function mockLookups(tables: RouteTable[]) {
  ec2Mock.on(DescribeRouteTablesCommand).resolves({ RouteTables: tables });
  ec2Mock.on(DescribeNetworkAclsCommand).resolves({
    NetworkAcls: [{ NetworkAclId: 'acl-0a', Associations: [{ SubnetId: SUBNET_ID }] }],
  });
  ec2Mock
    .on(DescribeVpcsCommand)
    .resolves({ Vpcs: [{ VpcId: VPC_ID, Tags: [{ Key: 'Name', Value: 'main-vpc' }] }] });
  ec2Mock.on(DescribeAvailabilityZonesCommand).resolves({
    AvailabilityZones: [{ ZoneName: 'us-east-1a', NetworkBorderGroup: 'us-east-1' }],
  });
}

function emulatorError(name: string, message: string) {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/subnets', () => {
  it('should list each subnet with its route table, network ACL, VPC name and border group', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    mockLookups([MAIN_TABLE, customTable(SUBNET_ID)]);

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        subnets: [
          {
            subnetId: SUBNET_ID,
            name: 'app',
            state: 'available',
            vpcId: VPC_ID,
            vpcName: 'main-vpc',
            cidrBlock: '10.0.1.0/24',
            ipv6CidrBlock: null,
            ipv6CidrAssociationId: null,
            availableIpAddressCount: 251,
            availabilityZone: 'us-east-1a',
            availabilityZoneId: 'use1-az1',
            networkBorderGroup: 'us-east-1',
            routeTableId: CUSTOM_TABLE_ID,
            routeTableName: 'public',
            routeTableExplicit: true,
            internetAccess: true,
            networkAclId: 'acl-0a',
            defaultForAz: false,
            mapPublicIpOnLaunch: false,
            assignIpv6AddressOnCreation: false,
            ipv6Native: false,
            enableDns64: false,
            hostnameType: 'ip-name',
            enableResourceNameDnsARecord: false,
            enableResourceNameDnsAAAARecord: false,
            subnetArn: SUBNET.SubnetArn,
            ownerId: '000000000000',
            blockPublicAccess: 'off',
            tags: [{ key: 'Name', value: 'app' }],
          },
        ],
      },
    });
  });

  it('should fall back to the main route table and report no internet access without an igw route', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    mockLookups([MAIN_TABLE, customTable()]);

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(response.body).toMatchObject({
      subnets: [{ routeTableId: MAIN_TABLE_ID, routeTableExplicit: false, internetAccess: false }],
    });
  });

  it('should filter every lookup by the VPC when vpcId is given', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [] });
    mockLookups([]);

    // Act
    await callRoutes(routes(), `/?vpcId=${VPC_ID}`);

    // Assert
    const filter = [{ Name: 'vpc-id', Values: [VPC_ID] }];
    expect(ec2Mock.commandCalls(DescribeSubnetsCommand)[0]?.args[0].input.Filters).toEqual(filter);
    expect(ec2Mock.commandCalls(DescribeRouteTablesCommand)[0]?.args[0].input.Filters).toEqual(
      filter,
    );
    expect(ec2Mock.commandCalls(DescribeVpcsCommand)[0]?.args[0].input.VpcIds).toEqual([VPC_ID]);
  });

  it('should answer 400 for a VPC ID that is not one', async () => {
    // Act
    const response = await callRoutes(routes(), '/?vpcId=subnet-0a');

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('GET /api/vpc/subnets/:subnetId', () => {
  it('should answer the subnet under a singular key', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    mockLookups([MAIN_TABLE]);

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`);

    // Assert
    expect(response.body).toMatchObject({ subnet: { subnetId: SUBNET_ID, vpcName: 'main-vpc' } });
  });

  it('should answer 404 for a missing subnet', async () => {
    // Arrange
    ec2Mock
      .on(DescribeSubnetsCommand)
      .rejects(
        emulatorError('InvalidSubnetID.NotFound', "The subnet ID 'subnet-0a' does not exist"),
      );

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`);

    // Assert
    expect(response.status).toBe(404);
  });
});

describe('POST /api/vpc/subnets', () => {
  const body = {
    vpcId: VPC_ID,
    subnets: [
      { name: 'one', availabilityZone: 'us-east-1a', cidrBlock: '10.0.1.0/24', tags: [] },
      { cidrBlock: '10.0.2.0/24', tags: [{ key: 'team', value: 'blue' }] },
      { cidrBlock: '10.0.3.0/24', tags: [] },
    ],
  };

  it('should create every subnet in order with its Name tag and answer 201', async () => {
    // Arrange
    let next = 0;
    ec2Mock.on(CreateSubnetCommand).callsFake((input) => {
      next += 1;
      return {
        Subnet: {
          SubnetId: `subnet-0${next}`,
          CidrBlock: input.CidrBlock,
          AvailabilityZone: input.AvailabilityZone ?? 'us-east-1a',
          Tags: input.TagSpecifications?.[0]?.Tags,
        },
      };
    });

    // Act
    const response = await callRoutes(routes(), '/', 'POST', body);

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      subnets: [
        {
          subnetId: 'subnet-01',
          name: 'one',
          cidrBlock: '10.0.1.0/24',
          availabilityZone: 'us-east-1a',
        },
        {
          subnetId: 'subnet-02',
          name: null,
          cidrBlock: '10.0.2.0/24',
          availabilityZone: 'us-east-1a',
        },
        {
          subnetId: 'subnet-03',
          name: null,
          cidrBlock: '10.0.3.0/24',
          availabilityZone: 'us-east-1a',
        },
      ],
      failure: null,
    });
    const inputs = ec2Mock.commandCalls(CreateSubnetCommand).map((call) => call.args[0].input);
    expect(inputs[0]).toEqual({
      VpcId: VPC_ID,
      CidrBlock: '10.0.1.0/24',
      AvailabilityZone: 'us-east-1a',
      TagSpecifications: [{ ResourceType: 'subnet', Tags: [{ Key: 'Name', Value: 'one' }] }],
    });
    expect(inputs[1]?.TagSpecifications).toEqual([
      { ResourceType: 'subnet', Tags: [{ Key: 'team', Value: 'blue' }] },
    ]);
    expect(inputs[2]?.TagSpecifications).toBeUndefined();
  });

  it('should stop at the first failure and report the created subnets with it', async () => {
    // Arrange
    ec2Mock
      .on(CreateSubnetCommand)
      .resolvesOnce({ Subnet: { SubnetId: 'subnet-01', CidrBlock: '10.0.1.0/24' } })
      .rejectsOnce(emulatorError('InvalidSubnet.Conflict', 'The CIDR 10.0.2.0/24 conflicts'));

    // Act
    const response = await callRoutes(routes(), '/', 'POST', body);

    // Assert
    expect(response).toEqual({
      status: 201,
      body: {
        subnets: [
          { subnetId: 'subnet-01', name: null, cidrBlock: '10.0.1.0/24', availabilityZone: null },
        ],
        failure: {
          index: 1,
          cidrBlock: '10.0.2.0/24',
          code: 'InvalidSubnet.Conflict',
          message: 'The CIDR 10.0.2.0/24 conflicts',
        },
      },
    });
    expect(ec2Mock.commandCalls(CreateSubnetCommand)).toHaveLength(2);
  });

  it('should answer the error when the first subnet fails', async () => {
    // Arrange
    ec2Mock
      .on(CreateSubnetCommand)
      .rejects(emulatorError('InvalidSubnet.Range', "The CIDR '10.9.0.0/24' is invalid."));

    // Act
    const response = await callRoutes(routes(), '/', 'POST', body);

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { code: 'InvalidSubnet.Range' } },
    });
  });

  it('should answer 400 for an invalid CIDR block or an empty subnet list', async () => {
    // Act
    const badCidr = await callRoutes(routes(), '/', 'POST', {
      vpcId: VPC_ID,
      subnets: [{ cidrBlock: '10.0.1.0', tags: [] }],
    });
    const noSubnets = await callRoutes(routes(), '/', 'POST', { vpcId: VPC_ID, subnets: [] });

    // Assert
    expect(badCidr.status).toBe(400);
    expect(noSubnets.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateSubnetCommand)).toHaveLength(0);
  });
});

describe('PATCH /api/vpc/subnets/:subnetId/settings', () => {
  it('should send one ModifySubnetAttribute per setting', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(ModifySubnetAttributeCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}/settings`, 'PATCH', {
      mapPublicIpOnLaunch: true,
      hostnameType: 'resource-name',
      enableResourceNameDnsARecord: true,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(ModifySubnetAttributeCommand).map((call) => call.args[0].input),
    ).toEqual([
      { SubnetId: SUBNET_ID, MapPublicIpOnLaunch: { Value: true } },
      { SubnetId: SUBNET_ID, PrivateDnsHostnameTypeOnLaunch: 'resource-name' },
      { SubnetId: SUBNET_ID, EnableResourceNameDnsARecordOnLaunch: { Value: true } },
    ]);
  });

  it('should send only the settings that change', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(ModifySubnetAttributeCommand).resolves({});

    // Act
    await callRoutes(routes(), `/${SUBNET_ID}/settings`, 'PATCH', {
      mapPublicIpOnLaunch: false,
      enableDns64: true,
    });

    // Assert
    expect(
      ec2Mock.commandCalls(ModifySubnetAttributeCommand).map((call) => call.args[0].input),
    ).toEqual([{ SubnetId: SUBNET_ID, EnableDns64: { Value: true } }]);
  });

  it('should take the first setting back when a later one is refused', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(ModifySubnetAttributeCommand).resolves({});
    ec2Mock
      .on(ModifySubnetAttributeCommand, { EnableDns64: { Value: true } })
      .rejects(emulatorError('InvalidParameterValue', 'No IPv6 block'));

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}/settings`, 'PATCH', {
      mapPublicIpOnLaunch: true,
      enableDns64: true,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(ModifySubnetAttributeCommand).at(-1)?.args[0].input).toEqual({
      SubnetId: SUBNET_ID,
      MapPublicIpOnLaunch: { Value: false },
    });
  });

  it('should answer 400 for an empty body or an unknown hostname type', async () => {
    // Act
    const empty = await callRoutes(routes(), `/${SUBNET_ID}/settings`, 'PATCH', {});
    const badType = await callRoutes(routes(), `/${SUBNET_ID}/settings`, 'PATCH', {
      hostnameType: 'dns-name',
    });

    // Assert
    expect(empty.status).toBe(400);
    expect(badType.status).toBe(400);
  });
});

describe('PUT /api/vpc/subnets/:subnetId/route-table', () => {
  function arrange(tables: RouteTable[]) {
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(DescribeRouteTablesCommand).resolves({ RouteTables: tables });
    ec2Mock.on(AssociateRouteTableCommand).resolves({});
    ec2Mock.on(ReplaceRouteTableAssociationCommand).resolves({});
    ec2Mock.on(DisassociateRouteTableCommand).resolves({});
  }

  function change(routeTableId: string) {
    return callRoutes(routes(), `/${SUBNET_ID}/route-table`, 'PUT', { routeTableId });
  }

  it('should associate a subnet that uses the main table with the chosen table', async () => {
    // Arrange
    arrange([MAIN_TABLE, customTable()]);

    // Act
    const response = await change(CUSTOM_TABLE_ID);

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)[0]?.args[0].input).toEqual({
      RouteTableId: CUSTOM_TABLE_ID,
      SubnetId: SUBNET_ID,
    });
  });

  it('should replace the explicit association when another table is chosen', async () => {
    // Arrange
    arrange([MAIN_TABLE, customTable(SUBNET_ID), OTHER_TABLE]);

    // Act
    await change(OTHER_TABLE_ID);

    // Assert
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-0custom',
      RouteTableId: OTHER_TABLE_ID,
    });
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)).toHaveLength(0);
  });

  it('should remove the explicit association when the main table is chosen', async () => {
    // Arrange
    arrange([MAIN_TABLE, customTable(SUBNET_ID)]);

    // Act
    await change(MAIN_TABLE_ID);

    // Assert
    expect(ec2Mock.commandCalls(DisassociateRouteTableCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-0custom',
    });
  });

  it('should change nothing when the subnet already uses the chosen table', async () => {
    // Arrange
    arrange([MAIN_TABLE, customTable(SUBNET_ID)]);

    // Act
    const sameExplicit = await change(CUSTOM_TABLE_ID);
    ec2Mock.on(DescribeRouteTablesCommand).resolves({ RouteTables: [MAIN_TABLE] });
    const sameMain = await change(MAIN_TABLE_ID);

    // Assert
    expect([sameExplicit.status, sameMain.status]).toEqual([204, 204]);
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(DisassociateRouteTableCommand)).toHaveLength(0);
  });

  it('should answer 400 for a route table that is deleted or in another VPC', async () => {
    // Arrange
    arrange([MAIN_TABLE]);

    // Act
    const response = await change(OTHER_TABLE_ID);

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: {
          code: 'InvalidParameterValue',
          message: `The subnet's VPC ${SUBNET.VpcId} has no route table ${OTHER_TABLE_ID}.`,
        },
      },
    });
  });
});

describe('DELETE /api/vpc/subnets/:subnetId', () => {
  beforeEach(() => {
    ec2Mock.on(DescribeRouteServerEndpointsCommand).resolves({});
    ec2Mock.on(DescribeClientVpnEndpointsCommand).resolves({});
    ec2Mock.on(DescribeTransitGatewayVpcAttachmentsCommand).resolves({});
  });

  it('should delete a subnet and answer 204', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(DeleteSubnetCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteSubnetCommand)[0]?.args[0].input).toEqual({
      SubnetId: SUBNET_ID,
    });
  });

  it('should refuse a default subnet with 409 DEFAULT_VPC_PROTECTED', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [{ ...SUBNET, DefaultForAz: true }] });

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`, 'DELETE');

    // Assert
    expect(response).toEqual({
      status: 409,
      body: {
        error: {
          code: 'DEFAULT_VPC_PROTECTED',
          message: 'Playground does not delete default subnets.',
        },
      },
    });
    expect(ec2Mock.commandCalls(DeleteSubnetCommand)).toHaveLength(0);
  });

  it('should refuse a subnet that a transit gateway attachment uses, with its ID', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(DescribeTransitGatewayVpcAttachmentsCommand).resolves({
      TransitGatewayVpcAttachments: [
        { TransitGatewayAttachmentId: 'tgw-attach-0a', State: 'deleted', SubnetIds: [SUBNET_ID] },
        {
          TransitGatewayAttachmentId: 'tgw-attach-0b',
          State: 'available',
          SubnetIds: ['subnet-1'],
        },
        { TransitGatewayAttachmentId: 'tgw-attach-0c', State: 'available', SubnetIds: [SUBNET_ID] },
      ],
    });

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          code: 'DependencyViolation',
          message: expect.stringContaining('The transit gateway attachment tgw-attach-0c uses'),
        },
      },
    });
    expect(ec2Mock.commandCalls(DeleteSubnetCommand)).toHaveLength(0);
  });

  it('should refuse a subnet with a Client VPN target network', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(DescribeClientVpnEndpointsCommand).resolves({
      ClientVpnEndpoints: [
        {
          ClientVpnEndpointId: 'cvpn-endpoint-0aaa',
          VpcId: SUBNET.VpcId,
          Status: { Code: 'available' },
        },
      ],
    });
    ec2Mock.on(DescribeClientVpnTargetNetworksCommand).resolves({
      ClientVpnTargetNetworks: [{ AssociationId: 'cvpn-assoc-0aaa', TargetNetworkId: SUBNET_ID }],
    });

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          message: `Disassociate the Client VPN target networks in this subnet first: ${SUBNET_ID} (cvpn-endpoint-0aaa).`,
        },
      },
    });
    expect(ec2Mock.commandCalls(DeleteSubnetCommand)).toHaveLength(0);
  });

  it('should refuse a subnet with a route server endpoint', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock.on(DescribeRouteServerEndpointsCommand).resolves({
      RouteServerEndpoints: [{ RouteServerEndpointId: 'rse-0aaa', State: 'available' }],
    });

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: { message: 'Delete the route server endpoints in this subnet first: rse-0aaa.' },
      },
    });
    expect(ec2Mock.commandCalls(DeleteSubnetCommand)).toHaveLength(0);
  });

  it('should answer 409 when the subnet still has dependencies', async () => {
    // Arrange
    ec2Mock.on(DescribeSubnetsCommand).resolves({ Subnets: [SUBNET] });
    ec2Mock
      .on(DeleteSubnetCommand)
      .rejects(emulatorError('DependencyViolation', 'The subnet has dependencies'));

    // Act
    const response = await callRoutes(routes(), `/${SUBNET_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(409);
  });
});
