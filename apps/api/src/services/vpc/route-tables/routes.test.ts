import {
  AssociateRouteTableCommand,
  CreateRouteCommand,
  CreateRouteTableCommand,
  DeleteRouteCommand,
  DeleteRouteTableCommand,
  DescribeInstancesCommand,
  DescribeInternetGatewaysCommand,
  DescribeNatGatewaysCommand,
  DescribeNetworkInterfacesCommand,
  DescribeRouteTablesCommand,
  DescribeSubnetsCommand,
  DescribeVpcsCommand,
  DisassociateRouteTableCommand,
  EC2Client,
  ReplaceRouteCommand,
  ReplaceRouteTableAssociationCommand,
  type RouteTable,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createRouteTablesRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const VPC_ID = 'vpc-0a';
const MAIN_ID = 'rtb-0aaa';
const TABLE_ID = 'rtb-0bbb';
const OTHER_ID = 'rtb-0ccc';

const MAIN_TABLE: RouteTable = {
  RouteTableId: MAIN_ID,
  VpcId: VPC_ID,
  OwnerId: '000000000000',
  Associations: [{ Main: true, RouteTableAssociationId: 'rtbassoc-0main' }],
  Routes: [
    {
      DestinationCidrBlock: '10.0.0.0/16',
      GatewayId: 'local',
      Origin: 'CreateRouteTable',
      State: 'active',
    },
  ],
  Tags: [],
};

const TABLE: RouteTable = {
  RouteTableId: TABLE_ID,
  VpcId: VPC_ID,
  OwnerId: '000000000000',
  Associations: [{ Main: false, SubnetId: 'subnet-01', RouteTableAssociationId: 'rtbassoc-01' }],
  Routes: [
    {
      DestinationCidrBlock: '10.0.0.0/16',
      GatewayId: 'local',
      Origin: 'CreateRouteTable',
      State: 'active',
    },
    {
      DestinationCidrBlock: '0.0.0.0/0',
      GatewayId: 'igw-0a',
      Origin: 'CreateRoute',
      State: 'active',
    },
    {
      DestinationCidrBlock: '10.1.0.0/16',
      NatGatewayId: 'nat-0a',
      Origin: 'CreateRoute',
      State: 'active',
    },
    {
      DestinationIpv6CidrBlock: '::/0',
      NetworkInterfaceId: 'eni-0a',
      Origin: 'CreateRoute',
      State: 'blackhole',
    },
    {
      DestinationCidrBlock: '10.2.0.0/16',
      InstanceId: 'i-0a',
      Origin: 'CreateRoute',
      State: 'blackhole',
    },
    {
      DestinationPrefixListId: 'pl-63a5400a',
      GatewayId: 'vpce-0a',
      Origin: 'CreateRoute',
      State: 'active',
    },
  ],
  Tags: [{ Key: 'Name', Value: 'public' }],
};

const OTHER_TABLE: RouteTable = {
  RouteTableId: OTHER_ID,
  VpcId: VPC_ID,
  Associations: [{ Main: false, SubnetId: 'subnet-02', RouteTableAssociationId: 'rtbassoc-02' }],
  Routes: [],
};

function routes() {
  return createRouteTablesRoutes(createTestContext());
}

function emulatorError(name: string, message: string) {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

/** DescribeRouteTables answers one table for RouteTableIds and every table for a VPC filter. */
function mockTables(tables: RouteTable[]) {
  ec2Mock.on(DescribeRouteTablesCommand).callsFake((input) => {
    if (input.RouteTableIds) {
      return {
        RouteTables: tables.filter((table) => input.RouteTableIds.includes(table.RouteTableId)),
      };
    }
    return { RouteTables: tables };
  });
  ec2Mock
    .on(DescribeVpcsCommand)
    .resolves({ Vpcs: [{ VpcId: VPC_ID, Tags: [{ Key: 'Name', Value: 'main-vpc' }] }] });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('GET /api/vpc/route-tables', () => {
  it('should list the tables with main flag, explicit associations and typed routes', async () => {
    // Arrange
    mockTables([MAIN_TABLE, TABLE]);

    // Act
    const response = await callRoutes(routes(), '/');

    // Assert
    expect(response.status).toBe(200);
    const { routeTables } = response.body as { routeTables: unknown[] };
    expect(routeTables[0]).toEqual({
      routeTableId: MAIN_ID,
      name: null,
      vpcId: VPC_ID,
      vpcName: 'main-vpc',
      main: true,
      mainAssociationId: 'rtbassoc-0main',
      subnetAssociations: [],
      routes: [
        {
          destination: '10.0.0.0/16',
          destinationType: 'ipv4',
          targetId: 'local',
          targetType: 'local',
          state: 'active',
          origin: 'CreateRouteTable',
          propagated: false,
        },
      ],
      ownerId: '000000000000',
      tags: [],
    });
    expect(routeTables[1]).toMatchObject({
      routeTableId: TABLE_ID,
      name: 'public',
      main: false,
      mainAssociationId: null,
      subnetAssociations: [{ subnetId: 'subnet-01', associationId: 'rtbassoc-01' }],
      routes: [
        { targetType: 'local' },
        { destination: '0.0.0.0/0', targetId: 'igw-0a', targetType: 'internet-gateway' },
        { destination: '10.1.0.0/16', targetId: 'nat-0a', targetType: 'nat-gateway' },
        {
          destination: '::/0',
          destinationType: 'ipv6',
          targetId: 'eni-0a',
          targetType: 'network-interface',
          state: 'blackhole',
        },
        { destination: '10.2.0.0/16', targetId: 'i-0a', targetType: 'instance' },
        {
          destination: 'pl-63a5400a',
          destinationType: 'prefix-list',
          targetId: 'vpce-0a',
          targetType: 'gateway-endpoint',
        },
      ],
    });
  });
});

describe('GET /api/vpc/route-tables/:routeTableId', () => {
  it('should add the subnets without an explicit association to the main table', async () => {
    // Arrange
    mockTables([MAIN_TABLE, TABLE]);
    ec2Mock.on(DescribeSubnetsCommand).resolves({
      Subnets: [
        { SubnetId: 'subnet-01', CidrBlock: '10.0.1.0/24', Tags: [{ Key: 'Name', Value: 'one' }] },
        { SubnetId: 'subnet-02', CidrBlock: '10.0.2.0/24' },
      ],
    });

    // Act
    const main = await callRoutes(routes(), `/${MAIN_ID}`);
    const custom = await callRoutes(routes(), `/${TABLE_ID}`);

    // Assert
    expect(main.body).toMatchObject({
      routeTable: {
        explicitSubnets: [],
        implicitSubnets: [{ subnetId: 'subnet-02', name: null, cidrBlock: '10.0.2.0/24' }],
      },
    });
    expect(custom.body).toMatchObject({
      routeTable: {
        explicitSubnets: [{ subnetId: 'subnet-01', name: 'one', cidrBlock: '10.0.1.0/24' }],
        implicitSubnets: [],
      },
    });
  });

  it('should answer 404 for a missing route table', async () => {
    // Arrange
    ec2Mock
      .on(DescribeRouteTablesCommand)
      .rejects(emulatorError('InvalidRouteTableID.NotFound', 'does not exist'));

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}`);

    // Assert
    expect(response.status).toBe(404);
  });
});

describe('POST /api/vpc/route-tables', () => {
  it('should create the table with its Name tag and answer 201', async () => {
    // Arrange
    mockTables([]);
    ec2Mock.on(CreateRouteTableCommand).resolves({
      RouteTable: { RouteTableId: TABLE_ID, VpcId: VPC_ID, Tags: [{ Key: 'Name', Value: 'web' }] },
    });

    // Act
    const response = await callRoutes(routes(), '/', 'POST', {
      vpcId: VPC_ID,
      name: 'web',
      tags: [],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      routeTable: { routeTableId: TABLE_ID, name: 'web', vpcName: 'main-vpc' },
    });
    expect(ec2Mock.commandCalls(CreateRouteTableCommand)[0]?.args[0].input).toEqual({
      VpcId: VPC_ID,
      TagSpecifications: [{ ResourceType: 'route-table', Tags: [{ Key: 'Name', Value: 'web' }] }],
    });
  });

  it('should answer 400 without a VPC', async () => {
    // Act
    const response = await callRoutes(routes(), '/', 'POST', { tags: [] });

    // Assert
    expect(response.status).toBe(400);
  });
});

describe('DELETE /api/vpc/route-tables/:routeTableId', () => {
  it('should delete a table that is not main', async () => {
    // Arrange
    mockTables([TABLE]);
    ec2Mock.on(DeleteRouteTableCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteRouteTableCommand)).toHaveLength(1);
  });

  it('should refuse the main route table with 409', async () => {
    // Arrange
    mockTables([MAIN_TABLE]);

    // Act
    const response = await callRoutes(routes(), `/${MAIN_ID}`, 'DELETE');

    // Assert
    expect(response).toMatchObject({ status: 409, body: { error: { code: 'MAIN_ROUTE_TABLE' } } });
    expect(ec2Mock.commandCalls(DeleteRouteTableCommand)).toHaveLength(0);
  });
});

describe('PUT /api/vpc/route-tables/:routeTableId/routes', () => {
  function save(body: unknown) {
    return callRoutes(routes(), `/${TABLE_ID}/routes`, 'PUT', body);
  }

  beforeEach(() => {
    mockTables([TABLE]);
    ec2Mock.on(DeleteRouteCommand).resolves({});
    ec2Mock.on(ReplaceRouteCommand).resolves({});
    ec2Mock.on(CreateRouteCommand).resolves({ Return: true });
  });

  it('should delete removed routes, replace changed targets and create new destinations', async () => {
    // Arrange
    const desired = [
      { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
      { destination: '10.1.0.0/16', targetType: 'network-interface', targetId: 'eni-0b' },
      { destination: '10.3.0.0/16', targetType: 'instance', targetId: 'i-0b' },
    ];

    // Act
    const response = await save({ routes: desired });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteRouteCommand).map((call) => call.args[0].input)).toEqual([
      { RouteTableId: TABLE_ID, DestinationIpv6CidrBlock: '::/0' },
      { RouteTableId: TABLE_ID, DestinationCidrBlock: '10.2.0.0/16' },
    ]);
    expect(ec2Mock.commandCalls(ReplaceRouteCommand).map((call) => call.args[0].input)).toEqual([
      { RouteTableId: TABLE_ID, DestinationCidrBlock: '10.1.0.0/16', NetworkInterfaceId: 'eni-0b' },
    ]);
    expect(ec2Mock.commandCalls(CreateRouteCommand).map((call) => call.args[0].input)).toEqual([
      { RouteTableId: TABLE_ID, DestinationCidrBlock: '10.3.0.0/16', InstanceId: 'i-0b' },
    ]);
  });

  it('should leave the local and endpoint routes alone', async () => {
    // Act
    await save({ routes: [] });

    // Assert
    const deleted = ec2Mock.commandCalls(DeleteRouteCommand).map((call) => call.args[0].input);
    expect(deleted).toHaveLength(4);
    expect(deleted).not.toContainEqual(
      expect.objectContaining({ DestinationCidrBlock: '10.0.0.0/16' }),
    );
    expect(deleted).not.toContainEqual(
      expect.objectContaining({ DestinationPrefixListId: 'pl-63a5400a' }),
    );
  });

  it('should answer 400 for a change to the local route', async () => {
    // Act
    const response = await save({
      routes: [{ destination: '10.0.0.0/16', targetType: 'internet-gateway', targetId: 'igw-0a' }],
    });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: {
          code: 'ROUTE_NOT_EDITABLE',
          message: 'The local route for 10.0.0.0/16 cannot be changed.',
        },
      },
    });
    expect(ec2Mock.commandCalls(CreateRouteCommand)).toHaveLength(0);
    expect(ec2Mock.commandCalls(DeleteRouteCommand)).toHaveLength(0);
  });

  it('should answer 400 for a repeated destination before calling the emulator', async () => {
    // Act
    const response = await save({
      routes: [
        { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
        { destination: '0.0.0.0/0', targetType: 'nat-gateway', targetId: 'nat-0a' },
      ],
    });

    // Assert
    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
    expect(ec2Mock.commandCalls(DescribeRouteTablesCommand)).toHaveLength(0);
  });

  it('should answer 400 for a target ID of the wrong type or a destination that is not a block', async () => {
    // Act
    const wrongTarget = await save({
      routes: [{ destination: '0.0.0.0/0', targetType: 'nat-gateway', targetId: 'igw-0a' }],
    });
    const badDestination = await save({
      routes: [{ destination: 'everywhere', targetType: 'internet-gateway', targetId: 'igw-0a' }],
    });

    // Assert
    expect(wrongTarget.status).toBe(400);
    expect(badDestination.status).toBe(400);
  });
});

describe('PUT /api/vpc/route-tables/:routeTableId/subnet-associations', () => {
  beforeEach(() => {
    mockTables([MAIN_TABLE, TABLE, OTHER_TABLE]);
    ec2Mock.on(DescribeSubnetsCommand).resolves({
      Subnets: [{ SubnetId: 'subnet-01' }, { SubnetId: 'subnet-02' }, { SubnetId: 'subnet-03' }],
    });
    ec2Mock.on(AssociateRouteTableCommand).resolves({});
    ec2Mock.on(ReplaceRouteTableAssociationCommand).resolves({});
    ec2Mock.on(DisassociateRouteTableCommand).resolves({});
  });

  it('should disassociate removed subnets, replace subnets of other tables and associate the rest', async () => {
    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-02', 'subnet-03'],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DisassociateRouteTableCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-01',
    });
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-02',
      RouteTableId: TABLE_ID,
    });
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)[0]?.args[0].input).toEqual({
      RouteTableId: TABLE_ID,
      SubnetId: 'subnet-03',
    });
  });

  it('should answer 400 for a subnet outside the VPC', async () => {
    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-0f'],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)).toHaveLength(0);
  });
});

describe('POST /api/vpc/route-tables/:routeTableId/main', () => {
  it('should move the main association to the table', async () => {
    // Arrange
    mockTables([MAIN_TABLE, TABLE]);
    ec2Mock.on(ReplaceRouteTableAssociationCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/main`, 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-0main',
      RouteTableId: TABLE_ID,
    });
  });

  it('should do nothing for the current main table', async () => {
    // Arrange
    mockTables([MAIN_TABLE]);

    // Act
    const response = await callRoutes(routes(), `/${MAIN_ID}/main`, 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand)).toHaveLength(0);
  });
});

describe('GET /api/vpc/route-tables/:routeTableId/targets', () => {
  it("should list the VPC's attached gateway, live NAT gateways, interfaces and live instances", async () => {
    // Arrange
    mockTables([TABLE]);
    ec2Mock.on(DescribeInternetGatewaysCommand).resolves({
      InternetGateways: [{ InternetGatewayId: 'igw-0a', Tags: [{ Key: 'Name', Value: 'gw' }] }],
    });
    ec2Mock.on(DescribeNatGatewaysCommand).resolves({
      NatGateways: [
        { NatGatewayId: 'nat-0a', State: 'available' },
        { NatGatewayId: 'nat-0b', State: 'deleted' },
      ],
    });
    ec2Mock.on(DescribeNetworkInterfacesCommand).resolves({
      NetworkInterfaces: [{ NetworkInterfaceId: 'eni-0a', Status: 'available', Description: 'db' }],
    });
    ec2Mock.on(DescribeInstancesCommand).resolves({
      Reservations: [{ Instances: [{ InstanceId: 'i-0a', State: { Name: 'running' } }] }],
    });

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/targets`);

    // Assert
    expect(response.body).toEqual({
      internetGateways: [{ id: 'igw-0a', name: 'gw', state: 'attached' }],
      natGateways: [{ id: 'nat-0a', name: null, state: 'available' }],
      networkInterfaces: [{ id: 'eni-0a', name: 'db', state: 'available' }],
      instances: [{ id: 'i-0a', name: null, state: 'running' }],
    });
    expect(ec2Mock.commandCalls(DescribeInternetGatewaysCommand)[0]?.args[0].input.Filters).toEqual(
      [{ Name: 'attachment.vpc-id', Values: [VPC_ID] }],
    );
    expect(ec2Mock.commandCalls(DescribeNatGatewaysCommand)[0]?.args[0].input.Filter).toEqual([
      { Name: 'vpc-id', Values: [VPC_ID] },
    ]);
    expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
      { Name: 'vpc-id', Values: [VPC_ID] },
      { Name: 'instance-state-name', Values: ['pending', 'running', 'stopping', 'stopped'] },
    ]);
  });
});
