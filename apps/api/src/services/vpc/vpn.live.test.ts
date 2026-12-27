import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import type { CustomerGatewaySummary } from './customer-gateways/customer-gateways-service.js';
import type { RouteTableDetail } from './route-tables/route-tables-service.js';
import type { TransitGatewayAttachmentSummary } from './transit-gateway-attachments/attachments-service.js';
import type { VirtualPrivateGatewaySummary } from './virtual-private-gateways/virtual-private-gateways-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';
import type { VpnConnectionDetail } from './vpn-connections/vpn-connections-service.js';

interface GatewayBody {
  virtualPrivateGateway: VirtualPrivateGatewaySummary;
}

interface ConnectionBody {
  vpnConnection: VpnConnectionDetail;
}

/** The emulator takes any certificate ARN for a customer gateway. */
function createCertificateArn(): string {
  const certificateId = `00000000-0000-0000-0000-${String(Date.now()).padStart(12, '0')}`;
  return `arn:aws:acm:us-east-1:000000000000:certificate/${certificateId}`;
}

describeLive('VPN (live)', () => {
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
    const enabled = await live.send(`${tablePath}/route-propagation`, 'PUT', {
      gatewayIds,
      previousGatewayIds: [],
    });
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

  it('should run a VPN connection from creation to deletion', async () => {
    const gateway = await live.send<GatewayBody>('vpc/virtual-private-gateways', 'POST', {
      name: live.name(),
    });
    const { virtualPrivateGatewayId } = gateway.body.virtualPrivateGateway;
    live.onCleanup(() =>
      live.send(`vpc/virtual-private-gateways/${virtualPrivateGatewayId}`, 'DELETE'),
    );
    // The block is new for each run: a deleted connection keeps its blocks in the emulator
    const randomBelow = (limit: number) => Math.floor(Math.random() * limit);
    const insideCidr = `169.254.${10 + randomBelow(150)}.${4 * randomBelow(64)}/30`;
    const input = {
      name: live.name(),
      target: { virtualPrivateGatewayId },
      customerGateway: { ipAddress: `203.0.113.${(Date.now() % 250) + 1}`, bgpAsn: 65020 },
      staticRoutesOnly: true,
      staticRoutes: ['192.168.10.0/24'],
      tunnels: [{ insideCidr, preSharedKey: 'example_key_1' }],
    };

    const created = await live.send<ConnectionBody>('vpc/vpn-connections', 'POST', input);
    expect(created.status).toBe(201);
    const { vpnConnectionId, customerGatewayId } = created.body.vpnConnection;
    const connectionPath = `vpc/vpn-connections/${vpnConnectionId}`;
    // Clean-up runs in reverse order: the connection goes before its gateway
    live.onCleanup(() => live.send(`vpc/customer-gateways/${customerGatewayId}`, 'DELETE'));
    live.onCleanup(() => live.send(connectionPath, 'DELETE'));
    const readConnection = async () =>
      (await live.send<ConnectionBody>(connectionPath)).body.vpnConnection;
    expect(created.body.vpnConnection.tunnels).toHaveLength(2);
    expect(created.body.vpnConnection.tunnels[0]).toMatchObject({
      status: 'DOWN',
      settings: { insideCidr, preSharedKey: 'example_key_1' },
    });

    const duplicate = await live.send('vpc/vpn-connections', 'POST', {
      ...input,
      customerGateway: { id: customerGatewayId },
    });
    expect(duplicate.status).toBe(409);

    const routes = await live.send(`${connectionPath}/static-routes`, 'PUT', {
      cidrBlocks: ['192.168.20.0/24'],
      previousCidrBlocks: ['192.168.10.0/24'],
    });
    // The saved route in another spelling stays: it is not a new one next to one that left
    const sameRoute = await live.send(`${connectionPath}/static-routes`, 'PUT', {
      cidrBlocks: ['192.168.20.9/24'],
      previousCidrBlocks: ['192.168.20.0/24'],
    });
    expect(sameRoute.status).toBe(204);
    const options = await live.send(`${connectionPath}/options`, 'PATCH', {
      localNetworkCidr: '192.168.0.0/16',
      remoteNetworkCidr: '10.0.0.0/8',
    });
    const outsideIpAddress = created.body.vpnConnection.tunnels[1]?.outsideIpAddress;
    // The emulator does not look the log group up
    const activityLog = {
      logGroupArn: `arn:aws:logs:us-east-1:000000000000:log-group:${live.name()}`,
      outputFormat: 'text',
    };
    const tunnel = await live.send(`${connectionPath}/tunnels/${outsideIpAddress}`, 'PATCH', {
      dpdTimeoutAction: 'restart',
      phase1DhGroupNumbers: [20],
      activityLog,
    });
    expect([routes.status, options.status, tunnel.status]).toEqual([204, 204, 204]);
    const changed = await readConnection();
    expect(changed.staticRoutes.map((route) => route.destinationCidrBlock)).toEqual([
      '192.168.20.0/24',
    ]);
    expect(changed).toMatchObject({
      localNetworkCidr: '192.168.0.0/16',
      remoteNetworkCidr: '10.0.0.0/8',
    });
    expect(changed.tunnels[1]?.settings).toMatchObject({
      dpdTimeoutAction: 'restart',
      phase1DhGroupNumbers: [20],
      activityLog,
      bgpLog: null,
    });
    const usedBlock = await live.send(`${connectionPath}/tunnels/${outsideIpAddress}`, 'PATCH', {
      insideCidr,
    });
    expect(usedBlock).toMatchObject({
      status: 409,
      body: { error: { code: 'TUNNEL_INSIDE_CIDR_IN_USE' } },
    });
    await live.send(`${connectionPath}/tunnels/${outsideIpAddress}`, 'PATCH', {
      activityLog: null,
    });
    expect((await readConnection()).tunnels[1]?.settings.activityLog).toBeNull();

    const file = await live.send<{ configuration: string }>(`${connectionPath}/configuration`);
    expect(file.body.configuration).toContain(vpnConnectionId);
    const gatewayInUse = await live.send(`vpc/customer-gateways/${customerGatewayId}`, 'DELETE');
    expect(gatewayInUse.status).toBe(409);
    expect((await live.send(connectionPath, 'DELETE')).status).toBe(204);
    expect((await live.send('vpc/vpn-connections/vpn-0123abcd')).status).toBe(404);
  });

  it('should connect an IPv6 device to a transit gateway and widen its tunnels', async () => {
    const gateway = await live.send<{ transitGateway: { transitGatewayId: string } }>(
      'vpc/transit-gateways',
      'POST',
      {
        name: live.name(),
        dnsSupport: true,
        vpnEcmpSupport: true,
        securityGroupReferencing: false,
        defaultRouteTableAssociation: true,
        defaultRouteTablePropagation: true,
        cidrBlocks: [],
      },
    );
    const { transitGatewayId } = gateway.body.transitGateway;
    const gatewayPath = `vpc/transit-gateways/${transitGatewayId}`;
    live.onCleanup(() => live.send(gatewayPath, 'DELETE'));
    await expect
      .poll(async () => (await live.send(gatewayPath)).body)
      .toMatchObject({ transitGateway: { state: 'available' } });
    const input = {
      name: live.name(),
      target: { transitGatewayId },
      customerGateway: {
        ipAddress: `2001:db8::${(Date.now() % 0xffff).toString(16)}`,
        bgpAsn: 65021,
        certificateArn: createCertificateArn(),
      },
      staticRoutesOnly: false,
    };

    const refused = await live.send('vpc/vpn-connections', 'POST', input);
    const created = await live.send<ConnectionBody>('vpc/vpn-connections', 'POST', {
      ...input,
      outsideIpAddressType: 'Ipv6',
    });
    const { vpnConnectionId, customerGatewayId, ...connection } = created.body.vpnConnection;
    const connectionPath = `vpc/vpn-connections/${vpnConnectionId}`;
    live.onCleanup(() => live.send(`vpc/customer-gateways/${customerGatewayId}`, 'DELETE'));
    live.onCleanup(() => live.send(connectionPath, 'DELETE'));
    const changed = await live.send(`${connectionPath}/options`, 'PATCH', {
      tunnelBandwidth: 'large',
    });
    const secondAddress = connection.tunnels[1]?.outsideIpAddress;
    const tunnelChanged = await live.send(`${connectionPath}/tunnels/${secondAddress}`, 'PATCH', {
      replayWindowSize: 900,
    });

    const renewed = await live.send(
      `${connectionPath}/tunnels/${secondAddress}/certificate`,
      'POST',
    );

    expect([refused.status, created.status, changed.status]).toEqual([400, 201, 204]);
    expect([tunnelChanged.status, renewed.status]).toEqual([204, 204]);
    expect(connection).toMatchObject({
      outsideIpAddressType: 'Ipv6',
      tunnelBandwidth: 'standard',
    });
    expect(connection.tunnels[0]?.outsideIpAddress).toContain(':');
    const read = await live.send<ConnectionBody>(connectionPath);
    expect(read.body.vpnConnection.tunnelBandwidth).toBe('large');
    expect(
      read.body.vpnConnection.tunnels.map(({ settings }) => settings.replayWindowSize),
    ).toEqual([connection.tunnels[0]?.settings.replayWindowSize, 900]);
    expect(read.body.vpnConnection.tunnels[1]?.certificateArn).not.toBe(
      connection.tunnels[1]?.certificateArn,
    );
  });

  it('should show the attachment of a VPN connection to a transit gateway', async () => {
    // Arrange
    const gateway = await live.send<{ transitGateway: { transitGatewayId: string } }>(
      'vpc/transit-gateways',
      'POST',
      {
        name: live.name(),
        dnsSupport: true,
        vpnEcmpSupport: true,
        securityGroupReferencing: false,
        defaultRouteTableAssociation: true,
        defaultRouteTablePropagation: true,
        cidrBlocks: [],
      },
    );
    const { transitGatewayId } = gateway.body.transitGateway;
    const gatewayPath = `vpc/transit-gateways/${transitGatewayId}`;
    live.onCleanup(() => live.send(gatewayPath, 'DELETE'));
    await expect
      .poll(async () => (await live.send(gatewayPath)).body)
      .toMatchObject({ transitGateway: { state: 'available' } });

    // Act
    const created = await live.send<ConnectionBody>('vpc/vpn-connections', 'POST', {
      name: live.name(),
      target: { transitGatewayId },
      customerGateway: { ipAddress: `198.51.100.${(Date.now() % 250) + 1}`, bgpAsn: 65022 },
      staticRoutesOnly: true,
    });

    // Assert
    expect(created.status).toBe(201);
    const { vpnConnectionId, customerGatewayId } = created.body.vpnConnection;
    live.onCleanup(() => live.send(`vpc/customer-gateways/${customerGatewayId}`, 'DELETE'));
    live.onCleanup(() => live.send(`vpc/vpn-connections/${vpnConnectionId}`, 'DELETE'));
    const readAttachment = async () => {
      const list = await live.send<{
        transitGatewayAttachments: TransitGatewayAttachmentSummary[];
      }>('vpc/transit-gateway-attachments');
      return list.body.transitGatewayAttachments.find(
        ({ resourceId }) => resourceId === vpnConnectionId,
      );
    };
    await expect.poll(readAttachment, { timeout: 10_000 }).toMatchObject({
      resourceType: 'vpn',
      state: 'available',
      transitGatewayId,
    });
    const attachmentId = (await readAttachment())?.attachmentId ?? '';
    const detail = await live.send(`vpc/transit-gateway-attachments/${attachmentId}`);
    expect(detail).toMatchObject({
      status: 200,
      body: { transitGatewayAttachment: { attachmentId, vpcSettings: null } },
    });
    expect((await live.send(gatewayPath, 'DELETE')).status).toBe(409);
  });

  it('should renew the certificate of a tunnel', async () => {
    const gateway = await live.send<GatewayBody>('vpc/virtual-private-gateways', 'POST', {
      name: live.name(),
    });
    const { virtualPrivateGatewayId } = gateway.body.virtualPrivateGateway;
    live.onCleanup(() =>
      live.send(`vpc/virtual-private-gateways/${virtualPrivateGatewayId}`, 'DELETE'),
    );
    const created = await live.send<ConnectionBody>('vpc/vpn-connections', 'POST', {
      target: { virtualPrivateGatewayId },
      customerGateway: {
        bgpAsn: 65021,
        certificateArn: createCertificateArn(),
      },
      staticRoutesOnly: false,
    });
    const { vpnConnectionId, customerGatewayId, tunnels } = created.body.vpnConnection;
    const connectionPath = `vpc/vpn-connections/${vpnConnectionId}`;
    live.onCleanup(() => live.send(`vpc/customer-gateways/${customerGatewayId}`, 'DELETE'));
    live.onCleanup(() => live.send(connectionPath, 'DELETE'));
    expect(created.body.vpnConnection.usesCertificate).toBe(true);
    const [first, second] = tunnels;

    const renewed = await live.send(
      `${connectionPath}/tunnels/${first?.outsideIpAddress}/certificate`,
      'POST',
    );

    expect(renewed.status).toBe(204);
    const after = (await live.send<ConnectionBody>(connectionPath)).body.vpnConnection.tunnels;
    expect(after[0]?.certificateArn).toMatch(/^arn:aws:acm:/);
    expect(after[0]?.certificateArn).not.toBe(first?.certificateArn);
    expect(after[1]?.certificateArn).toBe(second?.certificateArn);
  });
});
