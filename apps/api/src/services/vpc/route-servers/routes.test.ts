import {
  AssociateRouteServerCommand,
  CreateRouteServerCommand,
  CreateRouteServerEndpointCommand,
  CreateRouteServerPeerCommand,
  DeleteRouteServerCommand,
  DeleteRouteServerEndpointCommand,
  DeleteRouteServerPeerCommand,
  DescribeRouteServerEndpointsCommand,
  DescribeRouteServerPeersCommand,
  DescribeRouteServersCommand,
  DisableRouteServerPropagationCommand,
  DisassociateRouteServerCommand,
  EC2Client,
  EnableRouteServerPropagationCommand,
  GetRouteServerAssociationsCommand,
  GetRouteServerPropagationsCommand,
  ModifyRouteServerCommand,
  type RouteServer,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { createRouteServersRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const ROUTE_SERVER_ID = 'rs-0aaa';
const ENDPOINT_ID = 'rse-0aaa';
const PEER_ID = 'rsp-0aaa';
const VPC_ID = 'vpc-0aaa';
const SUBNET_ID = 'subnet-0aaa';
const TABLE_ID = 'rtb-0aaa';

function routeServer(overrides: Partial<RouteServer> = {}): RouteServer {
  return {
    RouteServerId: ROUTE_SERVER_ID,
    AmazonSideAsn: 65001,
    State: 'available',
    PersistRoutesState: 'enabled',
    PersistRoutesDuration: 2,
    Tags: [{ Key: 'Name', Value: 'core' }],
    ...overrides,
  };
}

const ASSOCIATION = { RouteServerId: ROUTE_SERVER_ID, VpcId: VPC_ID, State: 'associated' } as const;
const ENDPOINT = {
  RouteServerId: ROUTE_SERVER_ID,
  RouteServerEndpointId: ENDPOINT_ID,
  SubnetId: SUBNET_ID,
  EniId: 'eni-0aaa',
  EniAddress: '10.0.1.4',
  State: 'available',
} as const;

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createRouteServersRoutes(createTestContext()), path, method, body);
}

function mockAssociated(): void {
  ec2Mock.on(DescribeRouteServersCommand).resolves({ RouteServers: [routeServer()] });
  ec2Mock
    .on(GetRouteServerAssociationsCommand)
    .resolves({ RouteServerAssociations: [ASSOCIATION] });
}

beforeEach(() => {
  ec2Mock.reset();
});

describe('/api/vpc/route-servers', () => {
  it('should list the route servers with their VPC and not ask for the one of a deleted one', async () => {
    // Arrange
    ec2Mock.on(DescribeRouteServersCommand).resolves({
      RouteServers: [routeServer(), routeServer({ RouteServerId: 'rs-0old', State: 'deleted' })],
    });
    ec2Mock
      .on(GetRouteServerAssociationsCommand)
      .resolves({ RouteServerAssociations: [ASSOCIATION] });

    // Act
    const response = await call('/');

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        routeServers: [
          {
            routeServerId: ROUTE_SERVER_ID,
            name: 'core',
            state: 'available',
            amazonSideAsn: 65001,
            vpcId: VPC_ID,
            associationState: 'associated',
            persistRoutesState: 'enabled',
            persistRoutesDuration: 2,
            tags: [{ key: 'Name', value: 'core' }],
          },
          expect.objectContaining({ routeServerId: 'rs-0old', vpcId: null }),
        ],
      },
    });
    expect(ec2Mock.commandCalls(GetRouteServerAssociationsCommand)).toHaveLength(1);
  });

  it('should answer 404 for a route server that does not exist', async () => {
    ec2Mock.on(DescribeRouteServersCommand).resolves({ RouteServers: [] });

    expect((await call(`/${ROUTE_SERVER_ID}`)).status).toBe(404);
  });

  it('should create a route server that keeps its routes', async () => {
    // Arrange
    ec2Mock.on(CreateRouteServerCommand).resolves({ RouteServer: routeServer() });

    // Act
    const response = await call('/', 'POST', {
      name: 'core',
      amazonSideAsn: 65001,
      persistRoutesDuration: 2,
    });

    // Assert
    expect(response).toMatchObject({
      status: 201,
      body: { routeServer: { routeServerId: ROUTE_SERVER_ID, vpcId: null } },
    });
    expect(ec2Mock.commandCalls(CreateRouteServerCommand)[0]?.args[0].input).toEqual({
      AmazonSideAsn: 65001,
      PersistRoutes: 'enable',
      PersistRoutesDuration: 2,
      TagSpecifications: [{ ResourceType: 'route-server', Tags: [{ Key: 'Name', Value: 'core' }] }],
    });
  });

  it.each([
    ['no ASN', {}],
    ['ASN 0', { amazonSideAsn: 0 }],
    ['an ASN above 32 bits', { amazonSideAsn: 4_294_967_296 }],
    ['6 minutes', { amazonSideAsn: 65001, persistRoutesDuration: 6 }],
  ])('should refuse %s', async (_case, body) => {
    expect((await call('/', 'POST', body)).status).toBe(400);
    expect(ec2Mock.commandCalls(CreateRouteServerCommand)).toHaveLength(0);
  });

  it('should send no duration when routes are no longer persisted', async () => {
    // Arrange
    ec2Mock.on(ModifyRouteServerCommand).resolves({});

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}`, 'PATCH', { persistRoutesDuration: null });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(ModifyRouteServerCommand)[0]?.args[0].input).toEqual({
      RouteServerId: ROUTE_SERVER_ID,
      PersistRoutes: 'disable',
    });
  });

  it('should delete a route server', async () => {
    ec2Mock.on(DeleteRouteServerCommand).resolves({});

    expect((await call(`/${ROUTE_SERVER_ID}`, 'DELETE')).status).toBe(204);
  });
});

describe('/api/vpc/route-servers/:routeServerId/association', () => {
  it('should wait until the VPC is associated', async () => {
    // Arrange
    ec2Mock.on(AssociateRouteServerCommand).resolves({});
    ec2Mock
      .on(GetRouteServerAssociationsCommand)
      .resolvesOnce({ RouteServerAssociations: [] })
      .resolvesOnce({ RouteServerAssociations: [{ ...ASSOCIATION, State: 'associating' }] })
      .resolves({ RouteServerAssociations: [ASSOCIATION] });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/association`, 'PUT', { vpcId: VPC_ID });

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(GetRouteServerAssociationsCommand)).toHaveLength(3);
  });

  it('should answer 409 for a VPC that was associated before', async () => {
    // Arrange
    mockAssociated();
    ec2Mock.on(AssociateRouteServerCommand).resolves({});

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/association`, 'PUT', { vpcId: VPC_ID });

    // Assert
    expect(response.status).toBe(409);
    expect(ec2Mock.commandCalls(AssociateRouteServerCommand)).toHaveLength(0);
  });

  it('should refuse to disassociate a route server that has endpoints', async () => {
    // Arrange
    mockAssociated();
    ec2Mock.on(DescribeRouteServerEndpointsCommand).resolves({ RouteServerEndpoints: [ENDPOINT] });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/association`, 'DELETE');

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: { message: `Delete the route server endpoints of ${ROUTE_SERVER_ID} first.` },
      },
    });
    expect(ec2Mock.commandCalls(DisassociateRouteServerCommand)).toHaveLength(0);
  });

  it('should disassociate a route server whose endpoints are deleted', async () => {
    // Arrange
    ec2Mock.on(DescribeRouteServersCommand).resolves({ RouteServers: [routeServer()] });
    ec2Mock
      .on(GetRouteServerAssociationsCommand)
      .resolvesOnce({ RouteServerAssociations: [ASSOCIATION] })
      .resolves({ RouteServerAssociations: [] });
    ec2Mock
      .on(DescribeRouteServerEndpointsCommand)
      .resolves({ RouteServerEndpoints: [{ ...ENDPOINT, State: 'deleted' }] });
    ec2Mock.on(DisassociateRouteServerCommand).resolves({});

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/association`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DisassociateRouteServerCommand)[0]?.args[0].input).toEqual({
      RouteServerId: ROUTE_SERVER_ID,
      VpcId: VPC_ID,
    });
  });
});

describe('/api/vpc/route-servers/:routeServerId/endpoints', () => {
  it('should create an endpoint in a subnet', async () => {
    // Arrange
    mockAssociated();
    ec2Mock
      .on(CreateRouteServerEndpointCommand)
      .resolves({ RouteServerEndpoint: { ...ENDPOINT, State: 'pending' } });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/endpoints`, 'POST', { subnetId: SUBNET_ID });

    // Assert
    expect(response).toEqual({
      status: 201,
      body: {
        endpoint: {
          endpointId: ENDPOINT_ID,
          name: null,
          state: 'pending',
          failureReason: null,
          subnetId: SUBNET_ID,
          networkInterfaceId: 'eni-0aaa',
          networkInterfaceAddress: '10.0.1.4',
          tags: [],
        },
      },
    });
  });

  it('should refuse an endpoint of a route server without a VPC', async () => {
    // Arrange
    ec2Mock.on(DescribeRouteServersCommand).resolves({ RouteServers: [routeServer()] });
    ec2Mock.on(GetRouteServerAssociationsCommand).resolves({ RouteServerAssociations: [] });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/endpoints`, 'POST', { subnetId: SUBNET_ID });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: { error: { message: 'Associate the route server with a VPC first.' } },
    });
    expect(ec2Mock.commandCalls(CreateRouteServerEndpointCommand)).toHaveLength(0);
  });

  it('should wait until a deleted endpoint is gone', async () => {
    // Arrange
    ec2Mock.on(DeleteRouteServerEndpointCommand).resolves({});
    ec2Mock
      .on(DescribeRouteServerEndpointsCommand)
      .resolvesOnce({ RouteServerEndpoints: [{ ...ENDPOINT, State: 'deleting' }] })
      .resolves({ RouteServerEndpoints: [{ ...ENDPOINT, State: 'deleted' }] });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/endpoints/${ENDPOINT_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(DescribeRouteServerEndpointsCommand)).toHaveLength(2);
  });
});

describe('/api/vpc/route-servers/:routeServerId/peers', () => {
  const settings = { endpointId: ENDPOINT_ID, peerAddress: '10.0.1.50', peerAsn: 65002 };

  it('should list the peers with the state of their sessions', async () => {
    // Arrange
    ec2Mock.on(DescribeRouteServerPeersCommand).resolves({
      RouteServerPeers: [
        {
          RouteServerPeerId: PEER_ID,
          RouteServerEndpointId: ENDPOINT_ID,
          State: 'available',
          PeerAddress: '10.0.1.50',
          BgpOptions: { PeerAsn: 65002, PeerLivenessDetection: 'bfd' },
          BgpStatus: { Status: 'down' },
          BfdStatus: { Status: 'down' },
        },
      ],
    });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/peers`);

    // Assert
    expect(response.body).toEqual({
      peers: [
        {
          peerId: PEER_ID,
          name: null,
          state: 'available',
          failureReason: null,
          endpointId: ENDPOINT_ID,
          peerAddress: '10.0.1.50',
          peerAsn: 65002,
          livenessDetection: 'bfd',
          bgpStatus: 'down',
          bfdStatus: 'down',
          tags: [],
        },
      ],
    });
  });

  it('should create a peer with BGP keepalive by default', async () => {
    // Arrange
    ec2Mock.on(DescribeRouteServerEndpointsCommand).resolves({ RouteServerEndpoints: [ENDPOINT] });
    ec2Mock
      .on(CreateRouteServerPeerCommand)
      .resolves({ RouteServerPeer: { RouteServerPeerId: PEER_ID, State: 'pending' } });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/peers`, 'POST', settings);

    // Assert
    expect(response).toMatchObject({ status: 201, body: { peer: { peerId: PEER_ID } } });
    expect(ec2Mock.commandCalls(CreateRouteServerPeerCommand)[0]?.args[0].input).toEqual({
      RouteServerEndpointId: ENDPOINT_ID,
      PeerAddress: '10.0.1.50',
      BgpOptions: { PeerAsn: 65002, PeerLivenessDetection: 'bgp-keepalive' },
      TagSpecifications: undefined,
    });
  });

  it('should refuse an endpoint of another route server', async () => {
    // Arrange
    ec2Mock.on(DescribeRouteServerEndpointsCommand).resolves({ RouteServerEndpoints: [] });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/peers`, 'POST', settings);

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateRouteServerPeerCommand)).toHaveLength(0);
  });

  it('should refuse a peer address that is not IPv4', async () => {
    const body = { ...settings, peerAddress: 'fd00::1' };

    expect((await call(`/${ROUTE_SERVER_ID}/peers`, 'POST', body)).status).toBe(400);
  });

  it('should delete a peer', async () => {
    // Arrange
    ec2Mock.on(DeleteRouteServerPeerCommand).resolves({});
    ec2Mock.on(DescribeRouteServerPeersCommand).resolves({ RouteServerPeers: [] });

    // Act
    const response = await call(`/${ROUTE_SERVER_ID}/peers/${PEER_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
  });
});

describe('/api/vpc/route-servers/:routeServerId/propagations', () => {
  const path = `/${ROUTE_SERVER_ID}/propagations`;

  it('should list and enable propagations', async () => {
    // Arrange
    ec2Mock.on(GetRouteServerPropagationsCommand).resolves({
      RouteServerPropagations: [
        { RouteServerId: ROUTE_SERVER_ID, RouteTableId: TABLE_ID, State: 'available' },
      ],
    });
    ec2Mock.on(EnableRouteServerPropagationCommand).resolves({});

    // Act
    const list = await call(path);
    const enabled = await call(`${path}/${TABLE_ID}`, 'PUT');

    // Assert
    expect(list.body).toEqual({ propagations: [{ routeTableId: TABLE_ID, state: 'available' }] });
    expect(enabled.status).toBe(204);
    expect(ec2Mock.commandCalls(EnableRouteServerPropagationCommand)[0]?.args[0].input).toEqual({
      RouteServerId: ROUTE_SERVER_ID,
      RouteTableId: TABLE_ID,
    });
  });

  it('should wait until a disabled propagation is gone', async () => {
    // Arrange
    ec2Mock.on(DisableRouteServerPropagationCommand).resolves({});
    ec2Mock
      .on(GetRouteServerPropagationsCommand)
      .resolvesOnce({ RouteServerPropagations: [{ RouteTableId: TABLE_ID, State: 'deleting' }] })
      .resolves({ RouteServerPropagations: [] });

    // Act
    const response = await call(`${path}/${TABLE_ID}`, 'DELETE');

    // Assert
    expect(response.status).toBe(204);
    expect(ec2Mock.commandCalls(GetRouteServerPropagationsCommand)).toHaveLength(2);
  });
});
