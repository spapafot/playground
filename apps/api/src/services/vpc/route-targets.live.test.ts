import {
  AttachInternetGatewayCommand,
  AttachVpnGatewayCommand,
  CreateInternetGatewayCommand,
  CreateRouteTableCommand,
  CreateVpnGatewayCommand,
  DeleteInternetGatewayCommand,
  DeleteVpnGatewayCommand,
  DetachVpnGatewayCommand,
} from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways/egress-only-gateways-service.js';
import type { PeeringConnectionSummary } from './peering-connections/peering-connections-service.js';
import type { PrefixListSummary } from './prefix-lists/prefix-lists-service.js';
import type { RouteTableDetail } from './route-tables/route-tables-service.js';
import type { RouteTargets } from './route-tables/route-targets-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

describeLive('Route targets and edge associations', () => {
  const live = createLiveVpcContext('targets');

  async function createRouteTable(vpcId: string): Promise<string> {
    const { RouteTable } = await live.client().send(new CreateRouteTableCommand({ VpcId: vpcId }));
    return RouteTable?.RouteTableId ?? '';
  }

  async function getRouteTable(routeTableId: string): Promise<RouteTableDetail> {
    const path = `vpc/route-tables/${routeTableId}`;
    return (await live.send<{ routeTable: RouteTableDetail }>(path)).body.routeTable;
  }

  async function createVirtualPrivateGateway(vpcId: string): Promise<string> {
    const client = live.client();
    const { VpnGateway } = await client.send(new CreateVpnGatewayCommand({ Type: 'ipsec.1' }));
    const VpnGatewayId = VpnGateway?.VpnGatewayId ?? '';
    live.onCleanup(() => client.send(new DeleteVpnGatewayCommand({ VpnGatewayId })));
    await client.send(new AttachVpnGatewayCommand({ VpcId: vpcId, VpnGatewayId }));
    live.onCleanup(() => client.send(new DetachVpnGatewayCommand({ VpcId: vpcId, VpnGatewayId })));
    return VpnGatewayId;
  }

  async function createInternetGateway(vpcId: string): Promise<string> {
    const client = live.client();
    const { InternetGateway } = await client.send(new CreateInternetGatewayCommand({}));
    const InternetGatewayId = InternetGateway?.InternetGatewayId ?? '';
    live.onCleanup(() => client.send(new DeleteInternetGatewayCommand({ InternetGatewayId })));
    await client.send(new AttachInternetGatewayCommand({ VpcId: vpcId, InternetGatewayId }));
    return InternetGatewayId;
  }

  it('should route blocks and a prefix list to the gateways of the VPC', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.237.0.0/16', { ipv6: true });
    const accepterVpcId = await live.createVpc('10.238.0.0/16');
    const routeTableId = await createRouteTable(vpcId);
    const gatewayId = await createVirtualPrivateGateway(vpcId);
    const egressOnly = await live.send<{ egressOnlyInternetGateway: EgressOnlyGatewaySummary }>(
      'vpc/egress-only-internet-gateways',
      'POST',
      { vpcId },
    );
    const peering = await live.send<{ peeringConnection: PeeringConnectionSummary }>(
      'vpc/peering-connections',
      'POST',
      { requesterVpcId: vpcId, accepterVpcId },
    );
    const list = await live.send<{ prefixList: PrefixListSummary }>(
      'vpc/managed-prefix-lists',
      'POST',
      {
        name: live.name(),
        addressFamily: 'IPv4',
        maxEntries: 2,
        entries: [{ cidr: '192.168.0.0/24', description: null }],
      },
    );
    const { prefixListId } = list.body.prefixList;
    live.onCleanup(() => live.send(`vpc/managed-prefix-lists/${prefixListId}`, 'DELETE'));
    const eigwId = egressOnly.body.egressOnlyInternetGateway.egressOnlyInternetGatewayId;
    const { peeringConnectionId } = peering.body.peeringConnection;
    const routes = [
      { destination: '::/0', targetType: 'egress-only-internet-gateway', targetId: eigwId },
      {
        destination: '10.238.0.0/16',
        targetType: 'peering-connection',
        targetId: peeringConnectionId,
      },
      { destination: prefixListId, targetType: 'virtual-private-gateway', targetId: gatewayId },
    ];

    // Act
    const { body } = await live.send<{ targets: RouteTargets }>(
      `vpc/route-tables/${routeTableId}/targets`,
    );
    const saved = await live.send(`vpc/route-tables/${routeTableId}/routes`, 'PUT', {
      routes,
      previousRoutes: [],
    });
    const read = await getRouteTable(routeTableId);
    const associations = await live.send<{ associations: Array<{ resourceId: string }> }>(
      `vpc/managed-prefix-lists/${prefixListId}/associations`,
    );
    const cleared = await live.send(`vpc/route-tables/${routeTableId}/routes`, 'PUT', {
      routes: [],
      previousRoutes: routes,
    });

    // Assert
    expect(body.targets['egress-only-internet-gateway'].map(({ id }) => id)).toEqual([eigwId]);
    expect(body.targets['peering-connection'].map(({ id }) => id)).toEqual([peeringConnectionId]);
    expect(body.targets['virtual-private-gateway'].map(({ id }) => id)).toEqual([gatewayId]);
    expect([saved.status, cleared.status]).toEqual([204, 204]);
    for (const route of routes) expect(read.routes).toContainEqual(expect.objectContaining(route));
    expect(associations.body.associations.map(({ resourceId }) => resourceId)).toEqual([
      routeTableId,
    ]);
  });

  it('should move a gateway between tables and delete the VPC with an edge association', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.239.0.0/16');
    const firstTableId = await createRouteTable(vpcId);
    const secondTableId = await createRouteTable(vpcId);
    const gatewayId = await createInternetGateway(vpcId);
    const saveEdges = async (routeTableId: string, gatewayIds: string[]) => {
      const { edgeAssociations } = await getRouteTable(routeTableId);
      const previousGatewayIds = edgeAssociations.map((association) => association.gatewayId);
      const body = { gatewayIds, previousGatewayIds };
      return live.send(`vpc/route-tables/${routeTableId}/edge-associations`, 'PUT', body);
    };

    // Act
    const associated = await saveEdges(firstTableId, [gatewayId]);
    const moved = await saveEdges(secondTableId, [gatewayId]);
    const firstTable = await getRouteTable(firstTableId);
    const secondTable = await getRouteTable(secondTableId);
    const released = await saveEdges(secondTableId, []);
    const releasedTable = await getRouteTable(secondTableId);
    await saveEdges(secondTableId, [gatewayId]);
    const deleted = await live.send(`vpc/vpcs/${vpcId}`, 'DELETE');

    // Assert
    expect([associated.status, moved.status]).toEqual([204, 204]);
    expect(firstTable.edgeAssociations).toEqual([]);
    expect(secondTable.edgeAssociations).toMatchObject([{ gatewayId, state: 'associated' }]);
    expect(released.status).toBe(204);
    expect(releasedTable.edgeAssociations).toEqual([]);
    expect(deleted.status).toBe(204);
  });
});
