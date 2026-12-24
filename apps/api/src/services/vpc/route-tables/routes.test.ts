import {
  AssociateRouteTableCommand,
  CreateRouteCommand,
  CreateRouteTableCommand,
  DeleteRouteCommand,
  DeleteRouteTableCommand,
  DescribeEgressOnlyInternetGatewaysCommand,
  DescribeInstancesCommand,
  DescribeInternetGatewaysCommand,
  DescribeNatGatewaysCommand,
  DescribeNetworkInterfacesCommand,
  DescribeRouteTablesCommand,
  DescribeSubnetsCommand,
  DescribeTransitGatewayVpcAttachmentsCommand,
  DescribeVpcEndpointsCommand,
  DescribeVpcPeeringConnectionsCommand,
  DescribeVpcsCommand,
  DescribeVpnGatewaysCommand,
  DisableVgwRoutePropagationCommand,
  DisassociateRouteTableCommand,
  EC2Client,
  EnableVgwRoutePropagationCommand,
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

/** The routes of TABLE that Edit routes can change, as the page sends them. */
const EDITABLE_ROUTES = [
  { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
  { destination: '10.1.0.0/16', targetType: 'nat-gateway', targetId: 'nat-0a' },
  { destination: '::/0', targetType: 'network-interface', targetId: 'eni-0a' },
  { destination: '10.2.0.0/16', targetType: 'instance', targetId: 'i-0a' },
];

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
      edgeAssociations: [],
      propagatingGatewayIds: [],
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
  function save(body: object) {
    return callRoutes(routes(), `/${TABLE_ID}/routes`, 'PUT', {
      previousRoutes: EDITABLE_ROUTES,
      ...body,
    });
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

  it.each([
    ['egress-only-internet-gateway', 'eigw-0a', 'EgressOnlyInternetGatewayId'],
    ['gateway-load-balancer-endpoint', 'vpce-0a', 'VpcEndpointId'],
    ['peering-connection', 'pcx-0a', 'VpcPeeringConnectionId'],
    ['transit-gateway', 'tgw-0a', 'TransitGatewayId'],
    ['virtual-private-gateway', 'vgw-0a', 'GatewayId'],
  ])('should create a route to a %s', async (targetType, targetId, field) => {
    // Arrange
    mockTables([OTHER_TABLE]);

    // Act
    const response = await callRoutes(routes(), `/${OTHER_ID}/routes`, 'PUT', {
      routes: [{ destination: '10.9.0.0/16', targetType, targetId }],
      previousRoutes: [],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(CreateRouteCommand)[0]?.args[0].input).toEqual({
      RouteTableId: OTHER_ID,
      DestinationCidrBlock: '10.9.0.0/16',
      [field]: targetId,
    });
  });

  it('should take a prefix list as the destination, but not with an endpoint', async () => {
    // Arrange
    mockTables([OTHER_TABLE]);
    const saveTo = (targetType: string, targetId: string) =>
      callRoutes(routes(), `/${OTHER_ID}/routes`, 'PUT', {
        routes: [{ destination: 'pl-0abc', targetType, targetId }],
        previousRoutes: [],
      });

    // Act
    const toGateway = await saveTo('internet-gateway', 'igw-0a');
    const toEndpoint = await saveTo('gateway-load-balancer-endpoint', 'vpce-0a');

    // Assert
    expect([toGateway.status, toEndpoint.status]).toEqual([204, 400]);
    expect(ec2Mock.commandCalls(CreateRouteCommand).map((call) => call.args[0].input)).toEqual([
      { RouteTableId: OTHER_ID, DestinationPrefixListId: 'pl-0abc', GatewayId: 'igw-0a' },
    ]);
  });

  it('should leave a propagated route alone', async () => {
    // Arrange
    mockTables([
      {
        ...OTHER_TABLE,
        Routes: [
          {
            DestinationCidrBlock: '192.168.0.0/16',
            GatewayId: 'vgw-0a',
            Origin: 'EnableVgwRoutePropagation',
          },
        ],
      },
    ]);

    // Act
    const response = await callRoutes(routes(), `/${OTHER_ID}/routes`, 'PUT', {
      routes: [],
      previousRoutes: [],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DeleteRouteCommand)).toHaveLength(0);
  });

  it('should answer 409 and save nothing when a route was added after the page opened', async () => {
    // Act
    const response = await save({ routes: [], previousRoutes: EDITABLE_ROUTES.slice(1) });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          code: 'CHANGED_SINCE_OPENED',
          message: expect.stringContaining(`The routes of ${TABLE_ID} changed`) as string,
        },
      },
    });
    expect(ec2Mock.commandCalls(DeleteRouteCommand)).toHaveLength(0);
  });

  it('should put the routes back when a later change fails', async () => {
    // Arrange
    ec2Mock
      .on(CreateRouteCommand, { DestinationCidrBlock: '10.4.0.0/16' })
      .rejects(emulatorError('InvalidInstanceID.NotFound', 'no such instance'));

    // Act
    const response = await save({
      routes: [
        { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
        { destination: '10.1.0.0/16', targetType: 'network-interface', targetId: 'eni-0b' },
        { destination: '::/0', targetType: 'network-interface', targetId: 'eni-0a' },
        { destination: '10.3.0.0/16', targetType: 'internet-gateway', targetId: 'igw-0a' },
        { destination: '10.4.0.0/16', targetType: 'instance', targetId: 'i-0f' },
      ],
    });

    // Assert
    expect(response).toMatchObject({
      status: 404,
      body: { error: { message: 'no such instance' } },
    });
    const key = (DestinationCidrBlock: string) => ({
      RouteTableId: TABLE_ID,
      DestinationCidrBlock,
    });
    expect(ec2Mock.commandCalls(DeleteRouteCommand).map(({ args }) => args[0].input)).toEqual([
      key('10.2.0.0/16'),
      key('10.3.0.0/16'),
    ]);
    expect(ec2Mock.commandCalls(ReplaceRouteCommand).at(-1)?.args[0].input).toEqual({
      ...key('10.1.0.0/16'),
      NatGatewayId: 'nat-0a',
    });
    expect(ec2Mock.commandCalls(CreateRouteCommand).at(-1)?.args[0].input).toEqual({
      ...key('10.2.0.0/16'),
      InstanceId: 'i-0a',
    });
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

  it('should never delete a saved route that the save names in another spelling', async () => {
    // Arrange
    ec2Mock
      .on(CreateRouteCommand, { DestinationCidrBlock: '10.4.0.0/16' })
      .rejects(emulatorError('InvalidNetworkInterfaceID.NotFound', 'no such interface'));

    // Act
    const response = await save({
      routes: [
        ...EDITABLE_ROUTES.map((route) =>
          route.destination === '::/0' ? { ...route, destination: '0:0::0/0' } : route,
        ),
        { destination: '10.4.0.0/16', targetType: 'network-interface', targetId: 'eni-0f' },
      ],
    });

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(CreateRouteCommand)).toHaveLength(1);
    expect(ec2Mock.commandCalls(DeleteRouteCommand)).toHaveLength(0);
  });

  it.each([
    ['10.1.0.0/16', '10.1.0.5/16'],
    ['2001:db8::/32', '2001:0DB8:0::/32'],
  ])('should answer 400 for one network that is written as %s and %s', async (first, second) => {
    const response = await save({
      routes: [
        { destination: first, targetType: 'internet-gateway', targetId: 'igw-0a' },
        { destination: second, targetType: 'nat-gateway', targetId: 'nat-0a' },
      ],
    });

    expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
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
      previousSubnetIds: ['subnet-01'],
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
      previousSubnetIds: ['subnet-01'],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)).toHaveLength(0);
  });

  it('should answer 409 when a subnet joined the table after the page opened', async () => {
    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-03'],
      previousSubnetIds: [],
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'CHANGED_SINCE_OPENED' } },
    });
    expect(ec2Mock.commandCalls(DisassociateRouteTableCommand)).toHaveLength(0);
  });

  it('should put the associations back when a later change fails', async () => {
    // Arrange
    ec2Mock
      .on(AssociateRouteTableCommand, { SubnetId: 'subnet-03' })
      .rejects(emulatorError('InvalidSubnetID.NotFound', 'no such subnet'));
    ec2Mock
      .on(ReplaceRouteTableAssociationCommand)
      .resolves({ NewAssociationId: 'rtbassoc-0moved' });

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/subnet-associations`, 'PUT', {
      subnetIds: ['subnet-02', 'subnet-03'],
      previousSubnetIds: ['subnet-01'],
    });

    // Assert
    expect(response.status).toBe(404);
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand).at(-1)?.args[0].input).toEqual(
      { AssociationId: 'rtbassoc-0moved', RouteTableId: OTHER_ID },
    );
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand).at(-1)?.args[0].input).toEqual({
      RouteTableId: TABLE_ID,
      SubnetId: 'subnet-01',
    });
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

describe('PUT /api/vpc/route-tables/:routeTableId/edge-associations', () => {
  it('should take a gateway over from another table and release the one that left', async () => {
    // Arrange
    mockTables([
      {
        ...TABLE,
        Associations: [{ GatewayId: 'vgw-0a', RouteTableAssociationId: 'rtbassoc-0vgw' }],
      },
      {
        ...OTHER_TABLE,
        Associations: [{ GatewayId: 'igw-0a', RouteTableAssociationId: 'rtbassoc-0igw' }],
      },
    ]);
    ec2Mock.on(ReplaceRouteTableAssociationCommand).resolves({});
    ec2Mock.on(DisassociateRouteTableCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/edge-associations`, 'PUT', {
      gatewayIds: ['igw-0a'],
      previousGatewayIds: ['vgw-0a'],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DisassociateRouteTableCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-0vgw',
    });
    expect(ec2Mock.commandCalls(ReplaceRouteTableAssociationCommand)[0]?.args[0].input).toEqual({
      AssociationId: 'rtbassoc-0igw',
      RouteTableId: TABLE_ID,
    });
  });

  it('should associate a gateway again whose old association is still listed', async () => {
    // Arrange
    const oldAssociation = {
      GatewayId: 'igw-0a',
      RouteTableAssociationId: 'rtbassoc-0old',
      AssociationState: { State: 'disassociated' as const },
    };
    mockTables([{ ...TABLE, Associations: [...(TABLE.Associations ?? []), oldAssociation] }]);
    ec2Mock.on(AssociateRouteTableCommand).resolves({});

    // Act
    await callRoutes(routes(), `/${TABLE_ID}/edge-associations`, 'PUT', {
      gatewayIds: ['igw-0a'],
      previousGatewayIds: [],
    });

    // Assert
    expect(ec2Mock.commandCalls(AssociateRouteTableCommand)[0]?.args[0].input).toEqual({
      RouteTableId: TABLE_ID,
      GatewayId: 'igw-0a',
    });
    const table = await callRoutes(routes(), '/');
    expect(table.body).toMatchObject({ routeTables: [{ edgeAssociations: [] }] });
    // The subnets of the table keep their associations
    expect(ec2Mock.commandCalls(DisassociateRouteTableCommand)).toHaveLength(0);
  });
});

describe('PUT /api/vpc/route-tables/:routeTableId/route-propagation', () => {
  it('should turn propagation on for a new gateway and off for the one that left', async () => {
    // Arrange
    mockTables([{ ...TABLE, PropagatingVgws: [{ GatewayId: 'vgw-0a' }, { GatewayId: 'vgw-0b' }] }]);
    ec2Mock.on(EnableVgwRoutePropagationCommand).resolves({});
    ec2Mock.on(DisableVgwRoutePropagationCommand).resolves({});

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/route-propagation`, 'PUT', {
      gatewayIds: ['vgw-0b', 'vgw-0c'],
      previousGatewayIds: ['vgw-0a', 'vgw-0b'],
    });

    // Assert
    expect(response.status).toBe(204);
    expect(
      ec2Mock.commandCalls(DisableVgwRoutePropagationCommand).map(({ args }) => args[0].input),
    ).toEqual([{ RouteTableId: TABLE_ID, GatewayId: 'vgw-0a' }]);
    expect(
      ec2Mock.commandCalls(EnableVgwRoutePropagationCommand).map(({ args }) => args[0].input),
    ).toEqual([{ RouteTableId: TABLE_ID, GatewayId: 'vgw-0c' }]);
  });

  it.each([
    ['edge-associations', 'The edge associations of', DisassociateRouteTableCommand],
    ['route-propagation', 'The route propagation of', DisableVgwRoutePropagationCommand],
  ] as const)(
    'should answer 409 for %s that changed after the page opened',
    async (path, subject, write) => {
      // Arrange
      mockTables([
        {
          ...TABLE,
          Associations: [{ GatewayId: 'vgw-0a', RouteTableAssociationId: 'rtbassoc-0vgw' }],
          PropagatingVgws: [{ GatewayId: 'vgw-0a' }],
        },
      ]);

      // Act
      const response = await callRoutes(routes(), `/${TABLE_ID}/${path}`, 'PUT', {
        gatewayIds: [],
        previousGatewayIds: [],
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { message: expect.stringContaining(subject) as string } },
      });
      expect(ec2Mock.commandCalls(write as typeof DisassociateRouteTableCommand)).toHaveLength(0);
    },
  );

  it('should turn the propagation back on when a later gateway fails', async () => {
    // Arrange
    mockTables([{ ...TABLE, PropagatingVgws: [{ GatewayId: 'vgw-0a' }] }]);
    ec2Mock.on(DisableVgwRoutePropagationCommand).resolves({});
    ec2Mock.on(EnableVgwRoutePropagationCommand).resolves({});
    ec2Mock
      .on(EnableVgwRoutePropagationCommand, { GatewayId: 'vgw-0c' })
      .rejects(emulatorError('Gateway.NotAttached', 'not attached'));

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/route-propagation`, 'PUT', {
      gatewayIds: ['vgw-0c'],
      previousGatewayIds: ['vgw-0a'],
    });

    // Assert
    expect(response.status).toBe(409);
    expect(ec2Mock.commandCalls(EnableVgwRoutePropagationCommand).at(-1)?.args[0].input).toEqual({
      RouteTableId: TABLE_ID,
      GatewayId: 'vgw-0a',
    });
  });
});

describe('GET /api/vpc/route-tables/:routeTableId/targets', () => {
  it('should list, by target type, the resources of the VPC that can carry traffic', async () => {
    // Arrange
    mockTables([TABLE]);
    ec2Mock.on(DescribeEgressOnlyInternetGatewaysCommand).resolves({
      EgressOnlyInternetGateways: [
        { EgressOnlyInternetGatewayId: 'eigw-0a', Attachments: [{ VpcId: VPC_ID }] },
        { EgressOnlyInternetGatewayId: 'eigw-0b', Attachments: [{ VpcId: 'vpc-0other' }] },
      ],
    });
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [
        { VpcEndpointId: 'vpce-0a', State: 'Available', VpcEndpointType: 'GatewayLoadBalancer' },
        { VpcEndpointId: 'vpce-0b', State: 'Available', VpcEndpointType: 'Interface' },
      ],
    });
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
      Reservations: [
        {
          Instances: [
            { InstanceId: 'i-0a', State: { Name: 'running' } },
            { InstanceId: 'i-0b', State: { Name: 'shutting-down' } },
          ],
        },
      ],
    });
    ec2Mock.on(DescribeVpcPeeringConnectionsCommand).resolves({
      VpcPeeringConnections: [
        {
          VpcPeeringConnectionId: 'pcx-0a',
          Status: { Code: 'active' },
          RequesterVpcInfo: { VpcId: 'vpc-0other' },
          AccepterVpcInfo: { VpcId: VPC_ID },
        },
        {
          VpcPeeringConnectionId: 'pcx-0b',
          Status: { Code: 'deleted' },
          RequesterVpcInfo: { VpcId: VPC_ID },
        },
      ],
    });
    ec2Mock.on(DescribeTransitGatewayVpcAttachmentsCommand).resolves({
      TransitGatewayVpcAttachments: [{ TransitGatewayId: 'tgw-0a', State: 'available' }],
    });
    ec2Mock.on(DescribeVpnGatewaysCommand).resolves({
      VpnGateways: [
        { VpnGatewayId: 'vgw-0a', VpcAttachments: [{ VpcId: VPC_ID, State: 'attached' }] },
        { VpnGatewayId: 'vgw-0b', VpcAttachments: [{ VpcId: VPC_ID, State: 'detached' }] },
      ],
    });

    // Act
    const response = await callRoutes(routes(), `/${TABLE_ID}/targets`);

    // Assert
    expect(response.body).toEqual({
      targets: {
        'egress-only-internet-gateway': [{ id: 'eigw-0a', name: null, state: 'attached' }],
        'gateway-load-balancer-endpoint': [{ id: 'vpce-0a', name: null, state: 'Available' }],
        instance: [{ id: 'i-0a', name: null, state: 'running' }],
        'internet-gateway': [{ id: 'igw-0a', name: 'gw', state: 'attached' }],
        'nat-gateway': [{ id: 'nat-0a', name: null, state: 'available' }],
        'network-interface': [{ id: 'eni-0a', name: 'db', state: 'available' }],
        'peering-connection': [{ id: 'pcx-0a', name: null, state: 'active' }],
        'transit-gateway': [{ id: 'tgw-0a', name: null, state: 'available' }],
        'virtual-private-gateway': [{ id: 'vgw-0a', name: null, state: 'attached' }],
      },
    });
    expect(ec2Mock.commandCalls(DescribeInternetGatewaysCommand)[0]?.args[0].input.Filters).toEqual(
      [{ Name: 'attachment.vpc-id', Values: [VPC_ID] }],
    );
    expect(ec2Mock.commandCalls(DescribeNatGatewaysCommand)[0]?.args[0].input.Filter).toEqual([
      { Name: 'vpc-id', Values: [VPC_ID] },
    ]);
    expect(ec2Mock.commandCalls(DescribeInstancesCommand)[0]?.args[0].input.Filters).toEqual([
      { Name: 'vpc-id', Values: [VPC_ID] },
    ]);
  });
});
