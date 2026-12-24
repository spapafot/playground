import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { RouteServerEndpointSummary } from './route-servers/route-server-endpoints-service.js';
import type { RouteServerPeerSummary } from './route-servers/route-server-peers-service.js';
import type { RouteServerPropagation } from './route-servers/route-server-propagations-service.js';
import type { RouteServerSummary } from './route-servers/route-servers-service.js';
import type { RouteTableDetail } from './route-tables/route-tables-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const FIRST_SECOND_OCTET = 100;
const SECOND_OCTET_COUNT = 100;

describeLive('Route servers (live)', () => {
  const live = createLiveVpcContext('rs');
  // Two runs at the same time need different VPC blocks
  const secondOctet = FIRST_SECOND_OCTET + (Date.now() % SECOND_OCTET_COUNT);

  async function createRouteServer(body: Record<string, unknown>) {
    const created = await live.send<{ routeServer: RouteServerSummary }>(
      'vpc/route-servers',
      'POST',
      body,
    );
    expect(created.status).toBe(201);
    const path = `vpc/route-servers/${created.body.routeServer.routeServerId}`;
    live.onCleanup(() => live.send(path, 'DELETE'));
    live.onCleanup(() => live.send(`${path}/association`, 'DELETE'));
    return path;
  }

  async function readRouteServer(path: string): Promise<RouteServerSummary> {
    return (await live.send<{ routeServer: RouteServerSummary }>(path)).body.routeServer;
  }

  it('should take an endpoint, a peer and a propagation, and give the VPC back', async () => {
    const vpcId = await live.createVpc(`10.${secondOctet}.0.0/16`);
    const subnetId = await live.createSubnet(vpcId, `10.${secondOctet}.1.0/24`);
    const path = await createRouteServer({ name: live.name(), amazonSideAsn: 65001 });
    const endpointInput = { name: live.name(), subnetId };

    expect((await live.send(`${path}/endpoints`, 'POST', endpointInput)).status).toBe(409);
    expect((await live.send(`${path}/association`, 'PUT', { vpcId })).status).toBe(204);
    expect((await live.send(`${path}/association`, 'PUT', { vpcId })).status).toBe(409);
    expect(await readRouteServer(path)).toMatchObject({ vpcId, associationState: 'associated' });

    const { endpoint } = (
      await live.send<{ endpoint: RouteServerEndpointSummary }>(
        `${path}/endpoints`,
        'POST',
        endpointInput,
      )
    ).body;
    live.onCleanup(() => live.send(`${path}/endpoints/${endpoint.endpointId}`, 'DELETE'));
    const { peer } = (
      await live.send<{ peer: RouteServerPeerSummary }>(`${path}/peers`, 'POST', {
        endpointId: endpoint.endpointId,
        peerAddress: `10.${secondOctet}.1.50`,
        peerAsn: 65002,
        livenessDetection: 'bfd',
      })
    ).body;
    live.onCleanup(() => live.send(`${path}/peers/${peer.peerId}`, 'DELETE'));
    expect(peer).toMatchObject({ endpointId: endpoint.endpointId, bgpStatus: 'down' });

    const { routeTables } = (
      await live.send<{ routeTables: RouteTableDetail[] }>(`vpc/route-tables?vpcId=${vpcId}`)
    ).body;
    const propagationPath = `${path}/propagations/${routeTables[0]?.routeTableId}`;
    expect((await live.send(propagationPath, 'PUT')).status).toBe(204);
    const { propagations } = (
      await live.send<{ propagations: RouteServerPropagation[] }>(`${path}/propagations`)
    ).body;
    expect(propagations.map(({ routeTableId }) => routeTableId)).toEqual([
      routeTables[0]?.routeTableId,
    ]);

    // Each part holds the one below it
    await live.expectDeleteVpcBlocked(
      vpcId,
      `Delete the route server endpoints in this VPC first: ${endpoint.endpointId} (${endpointInput.name}).`,
    );
    for (const blocked of [`vpc/subnets/${subnetId}`, `${path}/association`]) {
      expect((await live.send(blocked, 'DELETE')).status).toBe(409);
    }
    for (const part of [
      propagationPath,
      `${path}/peers/${peer.peerId}`,
      `${path}/endpoints/${endpoint.endpointId}`,
      `${path}/association`,
    ]) {
      expect((await live.send(part, 'DELETE')).status).toBe(204);
    }
    expect(await readRouteServer(path)).toMatchObject({ vpcId: null, associationState: null });
    expect((await live.send(`vpc/subnets/${subnetId}`, 'DELETE')).status).toBe(204);
  });

  it('should turn persisted routes on and off', async () => {
    const path = await createRouteServer({ amazonSideAsn: 65001, persistRoutesDuration: 2 });
    expect(await readRouteServer(path)).toMatchObject({ persistRoutesDuration: 2 });

    expect((await live.send(path, 'PATCH', { persistRoutesDuration: null })).status).toBe(204);

    expect(await readRouteServer(path)).toMatchObject({ persistRoutesDuration: null });
    expect((await live.send('vpc/route-servers/rs-0123abcd')).status).toBe(404);
  });
});
