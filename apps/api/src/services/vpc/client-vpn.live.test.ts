import { CreateSecurityGroupCommand, DeleteSecurityGroupCommand } from '@aws-sdk/client-ec2';
import { expect, it } from 'vitest';
import { describeLive } from '../../test/live-emulator.js';
import { importTestCertificate } from '../apigateway/apigateway-live-helpers.js';
import type {
  AuthorizationRuleSummary,
  ClientVpnRouteSummary,
} from './client-vpn/access-service.js';
import type { ClientVpnEndpointSummary } from './client-vpn/endpoints-service.js';
import type { TargetNetworkSummary } from './client-vpn/target-networks-service.js';
import { createLiveVpcContext } from './vpc-live-context.js';

const AREA_PATH = 'vpc/client-vpn-endpoints';
const FIRST_SECOND_OCTET = 100;
const SECOND_OCTET_COUNT = 100;
const CLIENT_CIDR = '172.20.0.0/22';

describeLive('Client VPN (live)', () => {
  const live = createLiveVpcContext('cvpn');
  // Two runs at the same time need different VPC blocks
  const vpcCidr = `10.${FIRST_SECOND_OCTET + (Date.now() % SECOND_OCTET_COUNT)}.0.0/16`;
  const subnetCidr = (index: number) => vpcCidr.replace('0.0/16', `${index}.0/24`);

  async function importCertificate(): Promise<string> {
    const certificate = await importTestCertificate(`${live.name()}.example.com`);
    live.onCleanup(certificate.remove);
    return certificate.arn;
  }

  function settings(serverCertificateArn: string) {
    return {
      description: '',
      serverCertificateArn,
      connectionLog: null,
      clientConnectHandlerArn: null,
      dnsServers: [] as string[],
      splitTunnel: false,
      vpcId: null as string | null,
      securityGroupIds: [] as string[],
      vpnPort: 443,
      sessionTimeoutHours: 24,
      disconnectOnSessionTimeout: true,
      loginBanner: null as string | null,
      clientRouteEnforcement: false,
    };
  }

  async function read(path: string): Promise<ClientVpnEndpointSummary> {
    const { body } = await live.send<{ clientVpnEndpoint: ClientVpnEndpointSummary }>(path);
    return body.clientVpnEndpoint;
  }

  async function readRoutes(path: string): Promise<ClientVpnRouteSummary[]> {
    return (await live.send<{ routes: ClientVpnRouteSummary[] }>(`${path}/routes`)).body.routes;
  }

  async function readNetworks(path: string): Promise<TargetNetworkSummary[]> {
    const { body } = await live.send<{ targetNetworks: TargetNetworkSummary[] }>(
      `${path}/target-networks`,
    );
    return body.targetNetworks;
  }

  /** Disassociates everything first: an endpoint with a target network cannot be deleted. */
  function deleteAtTheEnd(path: string): void {
    live.onCleanup(async () => {
      for (const { associationId } of await readNetworks(path)) {
        await live.send(`${path}/target-networks/${associationId}`, 'DELETE');
      }
      await live.send(path, 'DELETE');
    });
  }

  async function create(path: string, body: unknown): Promise<string> {
    const response = await live.send<{ clientVpnEndpoint: ClientVpnEndpointSummary }>(
      path,
      'POST',
      body,
    );
    expect(response.status).toBe(201);
    const endpointPath = `${AREA_PATH}/${response.body.clientVpnEndpoint.clientVpnEndpointId}`;
    deleteAtTheEnd(endpointPath);
    return endpointPath;
  }

  it('should change the settings of an endpoint and keep it while it is associated', async () => {
    // Arrange
    const certificateArn = await importCertificate();
    const vpcId = await live.createVpc(vpcCidr);
    const subnetId = await live.createSubnet(vpcId, subnetCidr(1), 'us-east-1a');
    const { GroupId: groupId = '' } = await live.client().send(
      new CreateSecurityGroupCommand({
        GroupName: live.name(),
        Description: 'Client VPN test',
        VpcId: vpcId,
      }),
    );
    live.onCleanup(() => live.client().send(new DeleteSecurityGroupCommand({ GroupId: groupId })));

    // Act and assert: create
    const path = await create(AREA_PATH, {
      ...settings(certificateArn),
      clientCidrBlock: CLIENT_CIDR,
      endpointIpAddressType: 'ipv4',
      trafficIpAddressType: 'ipv4',
      transportProtocol: 'tcp',
      clientCertificateArn: certificateArn,
      samlProviderArn: null,
    });
    expect(await read(path)).toMatchObject({
      state: 'pending-associate',
      transportProtocol: 'tcp',
      clientCertificateArn: certificateArn,
      vpcId: null,
    });

    // Modify
    const change = {
      ...settings(certificateArn),
      description: 'Changed',
      dnsServers: ['10.0.0.2', '10.0.0.3'],
      splitTunnel: true,
      vpnPort: 1194,
      sessionTimeoutHours: 8,
      loginBanner: 'Staff only',
      connectionLog: { logGroupName: '/lc-vpc/clients', logStreamName: 'all' },
      vpcId,
      securityGroupIds: [groupId],
    };
    const added = {
      securityGroupIds: { add: [groupId], remove: [] },
      dnsServers: { servers: change.dnsServers, previous: [] },
    };
    expect((await live.send(path, 'PATCH', { ...change, ...added })).status).toBe(204);
    expect(await read(path)).toMatchObject(change);

    // Associate
    const association = await live.send(`${path}/target-networks`, 'POST', { subnetId });
    expect(association.status).toBe(204);
    expect(await readNetworks(path)).toMatchObject([
      { subnetId, vpcId, state: 'associated', securityGroupIds: [groupId] },
    ]);
    expect((await read(path)).state).toBe('available');

    // The endpoint, its subnet and its VPC stay while they are associated
    expect((await live.send(path, 'DELETE')).status).toBe(409);
    expect((await live.send(`vpc/subnets/${subnetId}`, 'DELETE')).status).toBe(409);
    await live.expectDeleteVpcBlocked(
      vpcId,
      `Disassociate the Client VPN target networks in this VPC first: ${subnetId} (${(await read(path)).clientVpnEndpointId}).`,
    );

    // Turn everything off again
    const plain = { ...settings(certificateArn), vpcId, securityGroupIds: [groupId] };
    const turnedOff = {
      ...plain,
      securityGroupIds: { add: [], remove: [] },
      dnsServers: { servers: [], previous: change.dnsServers },
    };
    expect((await live.send(path, 'PATCH', turnedOff)).status).toBe(204);
    expect(await read(path)).toMatchObject(plain);
  });

  it('should keep both kinds of authentication after a change and in the configuration', async () => {
    // Arrange
    const certificateArn = await importCertificate();
    const samlProviderArn = `arn:aws:iam::000000000000:saml-provider/${live.name()}`;
    const path = await create(AREA_PATH, {
      ...settings(certificateArn),
      clientCidrBlock: CLIENT_CIDR,
      endpointIpAddressType: 'ipv4',
      trafficIpAddressType: 'ipv4',
      transportProtocol: 'udp',
      clientCertificateArn: certificateArn,
      samlProviderArn,
    });

    // Act
    const changed = await live.send(path, 'PATCH', { description: 'Changed' });
    const { body } = await live.send<{ clientConfiguration: string }>(
      `${path}/client-configuration`,
    );

    // Assert
    expect(changed.status).toBe(204);
    expect(await read(path)).toMatchObject({
      description: 'Changed',
      clientCertificateArn: certificateArn,
      samlProviderArn,
    });
    expect(body.clientConfiguration).toContain('auth-federate');
    expect(body.clientConfiguration).toContain('-----BEGIN CERTIFICATE-----');
  });

  it('should set up an endpoint with the quickstart and manage its routes and rules', async () => {
    // Arrange
    const certificateArn = await importCertificate();
    const vpcId = await live.createVpc(vpcCidr);
    const firstSubnetId = await live.createSubnet(vpcId, subnetCidr(1), 'us-east-1a');
    const secondSubnetId = await live.createSubnet(vpcId, subnetCidr(2), 'us-east-1b');

    // Act
    const path = await create(`${AREA_PATH}/quickstart`, {
      clientCidrBlock: CLIENT_CIDR,
      vpcId,
      subnetIds: [firstSubnetId, secondSubnetId],
      serverCertificateArn: certificateArn,
    });

    // Assert
    const endpoint = await read(path);
    expect(endpoint).toMatchObject({ state: 'available', vpcId });
    expect(endpoint.securityGroupIds).toHaveLength(1);
    expect(await readNetworks(path)).toHaveLength(2);
    const rules = await live.send<{ authorizationRules: AuthorizationRuleSummary[] }>(
      `${path}/authorization-rules`,
    );
    expect(rules.body.authorizationRules).toMatchObject([
      { destinationCidrBlock: vpcCidr, accessGroupId: null },
    ]);

    // Routes: one per target network, and one added by hand
    const route = { destinationCidrBlock: '0.0.0.0/0', targetSubnetId: firstSubnetId };
    expect((await live.send(`${path}/routes`, 'POST', route)).status).toBe(204);
    expect((await readRoutes(path)).map(({ origin }) => origin).sort()).toEqual([
      'add-route',
      'associate',
      'associate',
    ]);
    const query = new URLSearchParams(route).toString();
    expect((await live.send(`${path}/routes?${query}`, 'DELETE')).status).toBe(204);

    // A rule for one group
    const rule = { destinationCidrBlock: '0.0.0.0/0', accessGroupId: 'developers' };
    const rulesPath = `${path}/authorization-rules`;
    expect((await live.send(rulesPath, 'POST', rule)).status).toBe(204);
    expect(
      (await live.send(`${rulesPath}?${new URLSearchParams(rule).toString()}`, 'DELETE')).status,
    ).toBe(204);

    const configuration = await live.send<{ clientConfiguration: string }>(
      `${path}/client-configuration`,
    );
    expect(configuration.body.clientConfiguration).toContain('remote ');
  });

  it('should leave no endpoint behind when the quickstart fails', async () => {
    // Arrange: two subnets of one Availability Zone cannot be associated
    const certificateArn = await importCertificate();
    const vpcId = await live.createVpc(vpcCidr);
    const subnetIds = [
      await live.createSubnet(vpcId, subnetCidr(1), 'us-east-1a'),
      await live.createSubnet(vpcId, subnetCidr(2), 'us-east-1a'),
    ];

    // Act
    const response = await live.send(`${AREA_PATH}/quickstart`, 'POST', {
      clientCidrBlock: CLIENT_CIDR,
      vpcId,
      subnetIds,
      serverCertificateArn: certificateArn,
    });

    // Assert
    expect(response.status).toBe(400);
    const { body } = await live.send<{ clientVpnEndpoints: ClientVpnEndpointSummary[] }>(AREA_PATH);
    expect(
      body.clientVpnEndpoints.filter(
        (endpoint) => endpoint.vpcId === vpcId && endpoint.state !== 'deleting',
      ),
    ).toEqual([]);
  });
});
