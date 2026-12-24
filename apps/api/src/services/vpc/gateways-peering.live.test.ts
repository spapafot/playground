import { CreateRouteCommand, CreateRouteTableCommand } from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { EgressOnlyGatewaySummary } from './egress-only-gateways/egress-only-gateways-service.js';
import type {
  PeeringConnectionSummary,
  PeeringRouteTable,
} from './peering-connections/peering-connections-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const GATEWAYS = 'vpc/egress-only-internet-gateways';
const PEERINGS = 'vpc/peering-connections';

describeLive('egress-only internet gateways and peering connections', () => {
  const live = createLiveVpcContext('peering');

  it('should create, read and delete an egress-only internet gateway', async () => {
    // Arrange
    const vpcId = await live.createVpc('10.231.0.0/16', { ipv6: true });
    const name = live.name();

    // Act
    const created = await live.send<{ egressOnlyInternetGateway: EgressOnlyGatewaySummary }>(
      GATEWAYS,
      'POST',
      { name, vpcId },
    );
    const { egressOnlyInternetGatewayId } = created.body.egressOnlyInternetGateway;
    const read = await live.send(`${GATEWAYS}/${egressOnlyInternetGatewayId}`);
    const deleted = await live.send(`${GATEWAYS}/${egressOnlyInternetGatewayId}`, 'DELETE');
    const readAgain = await live.send(`${GATEWAYS}/${egressOnlyInternetGatewayId}`);

    // Assert
    expect(created.status).toBe(201);
    expect(read.body).toMatchObject({
      egressOnlyInternetGateway: { name, state: 'attached', vpcId },
    });
    expect([deleted.status, readAgain.status]).toEqual([204, 404]);
  });

  it('should accept a peering connection, set its DNS and delete it with its routes', async () => {
    // Arrange
    const requesterVpcId = await live.createVpc('10.232.0.0/16');
    const accepterVpcId = await live.createVpc('10.233.0.0/16');
    for (const vpcId of [requesterVpcId, accepterVpcId]) {
      await live.send(`vpc/vpcs/${vpcId}/settings`, 'PATCH', { dnsHostnames: true });
    }
    const created = await live.send<{ peeringConnection: PeeringConnectionSummary }>(
      PEERINGS,
      'POST',
      { name: live.name(), requesterVpcId, accepterVpcId },
    );
    expect(created).toMatchObject({
      status: 201,
      body: { peeringConnection: { status: 'pending-acceptance' } },
    });
    const { peeringConnectionId } = created.body.peeringConnection;
    const path = `${PEERINGS}/${peeringConnectionId}`;
    const { RouteTable } = await live
      .client()
      .send(new CreateRouteTableCommand({ VpcId: requesterVpcId }));
    const routeTableId = RouteTable?.RouteTableId ?? '';

    // Act
    const accepted = await live.send(`${path}/accept`, 'POST');
    const dns = await live.send(`${path}/dns-settings`, 'PATCH', {
      requester: true,
      accepter: true,
    });
    await live.client().send(
      new CreateRouteCommand({
        RouteTableId: routeTableId,
        DestinationCidrBlock: '10.233.0.0/16',
        VpcPeeringConnectionId: peeringConnectionId,
      }),
    );
    const read = await live.send<{ peeringConnection: PeeringConnectionSummary }>(path);
    const tables = await live.send<{ routeTables: PeeringRouteTable[] }>(`${path}/route-tables`);
    const deleted = await live.send(`${path}?deleteRoutes=true`, 'DELETE');
    const table = await live.send<{ routeTable: { routes: Array<{ targetId: string }> } }>(
      `vpc/route-tables/${routeTableId}`,
    );
    const dnsAfterDelete = await live.send(`${path}/dns-settings`, 'PATCH', { requester: false });

    // Assert
    expect([accepted.status, dns.status, deleted.status]).toEqual([204, 204, 204]);
    expect(dnsAfterDelete.status).toBe(409);
    expect(read.body.peeringConnection).toMatchObject({
      status: 'active',
      requester: { allowsRemoteDnsResolution: true, cidrBlocks: ['10.232.0.0/16'] },
      accepter: { allowsRemoteDnsResolution: true, cidrBlocks: ['10.233.0.0/16'] },
    });
    expect(tables.body.routeTables).toEqual([
      expect.objectContaining({ routeTableId, destinations: ['10.233.0.0/16'] }),
    ]);
    expect(table.body.routeTable.routes.map((route) => route.targetId)).toEqual(['local']);
  });

  it('should reject a request, which then cannot be deleted', async () => {
    // Arrange
    const requesterVpcId = await live.createVpc('10.234.0.0/16');
    const accepterVpcId = await live.createVpc('10.235.0.0/16');
    const created = await live.send<{ peeringConnection: PeeringConnectionSummary }>(
      PEERINGS,
      'POST',
      { requesterVpcId, accepterVpcId },
    );
    const path = `${PEERINGS}/${created.body.peeringConnection.peeringConnectionId}`;

    // Act
    const rejected = await live.send(`${path}/reject`, 'POST');
    const read = await live.send(path);
    const deleted = await live.send(path, 'DELETE');

    // Assert
    expect(rejected.status).toBe(204);
    expect(read.body).toMatchObject({ peeringConnection: { status: 'rejected' } });
    expect(deleted).toMatchObject({
      status: 400,
      body: { error: { code: 'InvalidStateTransition' } },
    });
  });
});
