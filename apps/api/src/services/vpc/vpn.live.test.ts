import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { CustomerGatewaySummary } from './customer-gateways/customer-gateways-service.js';
import type { RouteTableDetail } from './route-tables/route-tables-service.js';
import type { VirtualPrivateGatewaySummary } from './virtual-private-gateways/virtual-private-gateways-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

interface GatewayBody {
  virtualPrivateGateway: VirtualPrivateGatewaySummary;
}

describeLive('VPN gateways (live)', () => {
  const live = createLiveVpcContext('vpn');

  async function createCustomerGateway(body: Record<string, unknown>) {
    const response = await live.send('vpc/customer-gateways', 'POST', body);
    if (response.status === 201) {
      const { customerGateway } = response.body as { customerGateway: CustomerGatewaySummary };
      live.onCleanup(() =>
        live.send(`vpc/customer-gateways/${customerGateway.customerGatewayId}`, 'DELETE'),
      );
    }
    return response;
  }

  it('should create a customer gateway once and delete it', async () => {
    // The address is unique per run: deleted gateways stay listed
    const ipAddress = `198.51.100.${(Date.now() % 250) + 1}`;
    const settings = { bgpAsn: 65010, ipAddress, deviceName: live.name() };

    const created = await createCustomerGateway({ ...settings, name: live.name() });
    const duplicate = await createCustomerGateway({ ...settings, name: 'another name' });

    expect(created).toMatchObject({
      status: 201,
      body: { customerGateway: { state: 'available', bgpAsn: '65010', ipAddress } },
    });
    expect(duplicate.status).toBe(409);
    const missing = await live.send('vpc/customer-gateways/cgw-0123abcd');
    expect(missing.status).toBe(404);
  });

  it('should attach a virtual private gateway and turn its route propagation on', async () => {
    const vpcId = await live.createVpc('10.212.0.0/16');
    const created = await live.send<GatewayBody>('vpc/virtual-private-gateways', 'POST', {
      name: live.name(),
      amazonSideAsn: 64555,
    });
    const { virtualPrivateGateway } = created.body;
    const gatewayPath = `vpc/virtual-private-gateways/${virtualPrivateGateway.virtualPrivateGatewayId}`;
    const readGateway = async () =>
      (await live.send<GatewayBody>(gatewayPath)).body.virtualPrivateGateway;

    const attached = await live.send(`${gatewayPath}/attachment`, 'PUT', { vpcId });
    expect(attached.status).toBe(204);
    expect(await readGateway()).toMatchObject({
      vpcId,
      attachmentState: 'attached',
      amazonSideAsn: 64555,
    });

    const { routeTables } = (
      await live.send<{ routeTables: RouteTableDetail[] }>(`vpc/route-tables?vpcId=${vpcId}`)
    ).body;
    const tablePath = `vpc/route-tables/${routeTables[0]?.routeTableId}`;
    const gatewayIds = [virtualPrivateGateway.virtualPrivateGatewayId];
    const enabled = await live.send(`${tablePath}/route-propagation`, 'PUT', { gatewayIds });
    expect(enabled.status).toBe(204);
    expect((await live.send(tablePath)).body).toMatchObject({
      routeTable: { propagatingGatewayIds: gatewayIds },
    });

    const inUse = await live.send(gatewayPath, 'DELETE');
    expect(inUse.status).toBe(409);
    expect((await live.send(`${gatewayPath}/attachment`, 'DELETE')).status).toBe(204);
    expect(await readGateway()).toMatchObject({ vpcId: null, attachmentState: 'detached' });
    expect((await live.send(gatewayPath, 'DELETE')).status).toBe(204);
  });
});
