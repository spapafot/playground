import {
  AllocateAddressCommand,
  AssignIpv6AddressesCommand,
  AssignPrivateIpAddressesCommand,
  AssociateAddressCommand,
  AttachInternetGatewayCommand,
  CreateInternetGatewayCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  DeleteInternetGatewayCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeAddressesCommand,
  DescribeNetworkInterfacesCommand,
  DescribeVpcsCommand,
  DetachInternetGatewayCommand,
  DisassociateAddressCommand,
  EC2Client,
  ReleaseAddressCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, emulatorAvailable, liveApp } from '../../../test/live-emulator.js';
import type { NetworkInterfaceSummary } from './network-interfaces-service.js';

const VPC_CIDR = '10.61.0.0/16';
const SUBNET_CIDR = '10.61.1.0/24';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const WAIT_MS = 10_000;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-network-interface-settings-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdInterfaceIds: string[] = [];
const allocationIds: string[] = [];
let vpcId = '';
let subnetId = '';
let gatewayId = '';
/** The first 64 bits of the subnet's IPv6 range, such as "2001:db8:1:2::". */
let ipv6Prefix = '';

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2/network-interfaces${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

async function createInterface(settings: Record<string, unknown> = {}): Promise<string> {
  const { status, body } = await send('', 'POST', { subnetId, ...settings });
  expect(status).toBe(HTTP_CREATED);
  const { networkInterfaceId } = (body as { networkInterface: { networkInterfaceId: string } })
    .networkInterface;
  createdInterfaceIds.push(networkInterfaceId);
  return networkInterfaceId;
}

async function getInterface(networkInterfaceId: string): Promise<NetworkInterfaceSummary> {
  const { body } = await send(`/${networkInterfaceId}`);
  return (body as { networkInterface: NetworkInterfaceSummary }).networkInterface;
}

async function readIpv6Block(): Promise<string> {
  const { Vpcs } = await getSeedClient().send(new DescribeVpcsCommand({ VpcIds: [vpcId] }));
  const [association] = Vpcs?.[0]?.Ipv6CidrBlockAssociationSet ?? [];
  expect(association?.Ipv6CidrBlockState?.State).toBe('associated');
  return association?.Ipv6CidrBlock ?? '';
}

async function readAssociation(allocationId: string) {
  const { Addresses } = await getSeedClient().send(
    new DescribeAddressesCommand({ AllocationIds: [allocationId] }),
  );
  return { id: Addresses?.[0]?.AssociationId, on: Addresses?.[0]?.NetworkInterfaceId };
}

/** The addresses of an interface as EC2 has them, each with its Elastic IP allocation. */
async function readAddresses(networkInterfaceId: string) {
  const { NetworkInterfaces } = await getSeedClient().send(
    new DescribeNetworkInterfacesCommand({ NetworkInterfaceIds: [networkInterfaceId] }),
  );
  const [found] = NetworkInterfaces ?? [];
  return {
    ipv4: (found?.PrivateIpAddresses ?? []).map((address) => [
      address.PrivateIpAddress,
      address.Association?.AllocationId ?? null,
    ]),
    ipv6: (found?.Ipv6Addresses ?? []).map((address) => address.Ipv6Address),
  };
}

/** An interface made through the SDK's calls: a secondary address with an Elastic IP address. */
async function createInterfaceWithElasticIp(address: string) {
  const networkInterfaceId = await createInterface();
  await getSeedClient().send(
    new AssignPrivateIpAddressesCommand({
      NetworkInterfaceId: networkInterfaceId,
      PrivateIpAddresses: [address],
    }),
  );
  const { AllocationId: allocationId = '' } = await getSeedClient().send(
    new AllocateAddressCommand({ Domain: 'vpc' }),
  );
  allocationIds.push(allocationId);
  await getSeedClient().send(
    new AssociateAddressCommand({
      AllocationId: allocationId,
      NetworkInterfaceId: networkInterfaceId,
      PrivateIpAddress: address,
    }),
  );
  return { networkInterfaceId, allocationId };
}

async function assignIpv6(networkInterfaceId: string, address: string): Promise<void> {
  await getSeedClient().send(
    new AssignIpv6AddressesCommand({
      NetworkInterfaceId: networkInterfaceId,
      Ipv6Addresses: [address],
    }),
  );
}

beforeAll(async () => {
  if (!emulatorAvailable) return;
  const { Vpc } = await getSeedClient().send(
    new CreateVpcCommand({ CidrBlock: VPC_CIDR, AmazonProvidedIpv6CidrBlock: true }),
  );
  vpcId = Vpc?.VpcId ?? '';
  const vpcBlock = await vi.waitFor(readIpv6Block, WAIT_MS);
  const { Subnet } = await getSeedClient().send(
    new CreateSubnetCommand({
      VpcId: vpcId,
      CidrBlock: SUBNET_CIDR,
      Ipv6CidrBlock: vpcBlock.replace('/56', '/64'),
    }),
  );
  subnetId = Subnet?.SubnetId ?? '';
  ipv6Prefix = vpcBlock.replace('/56', '');
  // An Elastic IP address needs a VPC with an internet gateway
  const gateway = await getSeedClient().send(new CreateInternetGatewayCommand({}));
  gatewayId = gateway.InternetGateway?.InternetGatewayId ?? '';
  await getSeedClient().send(
    new AttachInternetGatewayCommand({ InternetGatewayId: gatewayId, VpcId: vpcId }),
  );
});

afterAll(async () => {
  for (const allocationId of allocationIds) {
    const association = await readAssociation(allocationId);
    if (association.id) {
      await getSeedClient().send(new DisassociateAddressCommand({ AssociationId: association.id }));
    }
    await getSeedClient().send(new ReleaseAddressCommand({ AllocationId: allocationId }));
  }
  for (const networkInterfaceId of createdInterfaceIds) {
    await send(`/${networkInterfaceId}`, 'DELETE');
  }
  if (gatewayId) {
    const gateway = { InternetGatewayId: gatewayId };
    await getSeedClient().send(new DetachInternetGatewayCommand({ ...gateway, VpcId: vpcId }));
    await getSeedClient().send(new DeleteInternetGatewayCommand(gateway));
  }
  if (subnetId) await getSeedClient().send(new DeleteSubnetCommand({ SubnetId: subnetId }));
  if (vpcId) await getSeedClient().send(new DeleteVpcCommand({ VpcId: vpcId }));
});

describeLive('EC2 network interface settings against the emulator', () => {
  it('should create an interface with prefixes of both families and an idle timeout', async () => {
    // Act
    const networkInterfaceId = await createInterface({
      ipv4Prefixes: { prefixes: ['10.61.1.64/28'] },
      ipv6Prefixes: { count: 2 },
      idleTimeouts: { udp: 45 },
    });

    // Assert
    const networkInterface = await getInterface(networkInterfaceId);
    expect(networkInterface.ipv4Prefixes).toEqual(['10.61.1.64/28']);
    expect(networkInterface.ipv6Prefixes).toHaveLength(2);
    expect(networkInterface.idleTimeouts).toEqual({
      tcpEstablished: null,
      udpStream: null,
      udp: 45,
    });
  });

  it('should create interfaces with automatic and with chosen IPv6 addresses', async () => {
    // Arrange
    const chosen = [`${ipv6Prefix}aa`, `${ipv6Prefix}ab`];

    // Act
    const automaticId = await createInterface({ ipv6Addresses: { count: 2 } });
    const chosenId = await createInterface({ ipv6Addresses: { addresses: chosen } });

    // Assert
    expect((await getInterface(automaticId)).ipv6Addresses).toHaveLength(2);
    expect((await getInterface(chosenId)).ipv6Addresses).toEqual(chosen);
  });

  it('should refuse a prefix outside the subnet', async () => {
    // Act
    const { status, body } = await send('', 'POST', {
      subnetId,
      ipv4Prefixes: { prefixes: ['10.99.1.16/28'] },
    });

    // Assert
    expect(status).toBe(HTTP_BAD_REQUEST);
    expect(body).toMatchObject({ error: { code: 'InvalidParameterValue' } });
  });

  it('should add an IPv6 address and IPv6 prefixes, and keep a timeout that is left out', async () => {
    // Arrange
    const networkInterfaceId = await createInterface();

    // Act
    const responses = [
      await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', { assignIpv6Count: 1 }),
      await send(`/${networkInterfaceId}/ipv6-prefixes`, 'PUT', { assign: { count: 1 } }),
      await send(`/${networkInterfaceId}`, 'PATCH', {
        idleTimeouts: { tcpEstablished: 600, udp: 45 },
      }),
      await send(`/${networkInterfaceId}`, 'PATCH', {
        idleTimeouts: { udpStream: 90 },
      }),
    ];

    // Assert
    expect(responses.map((response) => response.status)).toEqual(
      responses.map(() => HTTP_NO_CONTENT),
    );
    const networkInterface = await getInterface(networkInterfaceId);
    expect(networkInterface.ipv6Addresses).toHaveLength(1);
    expect(networkInterface.ipv6Prefixes).toHaveLength(1);
    expect(networkInterface.idleTimeouts).toEqual({
      tcpEstablished: 600,
      udpStream: 90,
      udp: 45,
    });
  });

  it('should take IPv6 addresses and prefixes away, and put others in their place', async () => {
    // Arrange
    const networkInterfaceId = await createInterface();
    await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', { assignIpv6Count: 2 });
    await send(`/${networkInterfaceId}/ipv6-prefixes`, 'PUT', { assign: { count: 2 } });
    const before = await getInterface(networkInterfaceId);
    const [address = '', keptAddress = ''] = before.ipv6Addresses;
    const [prefix = '', keptPrefix = ''] = before.ipv6Prefixes;
    const named = `${ipv6Prefix}d`;

    // Act
    const statuses = [
      await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', {
        unassignIpv6: [address],
        assignIpv6: [named],
      }),
      await send(`/${networkInterfaceId}/ipv6-prefixes`, 'PUT', { unassign: [prefix] }),
      // Gone already: the page shows an older state
      await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', { unassignIpv6: [address] }),
      await send(`/${networkInterfaceId}/ipv6-prefixes`, 'PUT', { unassign: [prefix] }),
    ].map((response) => response.status);

    // Assert
    expect(statuses).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT, HTTP_CONFLICT, HTTP_CONFLICT]);
    const after = await getInterface(networkInterfaceId);
    expect([...after.ipv6Addresses].sort()).toEqual([keptAddress, named].sort());
    expect(after.ipv6Prefixes).toEqual([keptPrefix]);
  });

  it('should give a moved address and its Elastic IP address back when a later part is refused', async () => {
    // Arrange
    const address = '10.61.1.50';
    const ipv6InUse = `${ipv6Prefix}a`;
    const { networkInterfaceId: holderId, allocationId } =
      await createInterfaceWithElasticIp(address);
    await assignIpv6(holderId, ipv6InUse);
    const targetId = await createInterface();
    const before = [await readAddresses(holderId), await readAddresses(targetId)];

    // Act
    const { status, body } = await send(`/${targetId}/ip-addresses`, 'PUT', {
      assignIpv4: [address],
      assignIpv6: [ipv6InUse],
      allowReassignment: true,
    });

    // Assert
    expect(status).toBe(HTTP_CONFLICT);
    expect(body).toMatchObject({
      error: { code: 'InvalidIPAddress.InUse', message: `Address ${ipv6InUse} is in use.` },
    });
    expect([await readAddresses(holderId), await readAddresses(targetId)]).toEqual(before);
    expect(before[0]?.ipv4).toContainEqual([address, allocationId]);
    expect((await readAssociation(allocationId)).on).toBe(holderId);
  });

  it('should keep an address with its Elastic IP address when a new address is refused', async () => {
    // Arrange
    const address = '10.61.1.51';
    const ipv6InUse = `${ipv6Prefix}b`;
    const { networkInterfaceId, allocationId } = await createInterfaceWithElasticIp(address);
    await assignIpv6(await createInterface(), ipv6InUse);
    const before = await readAddresses(networkInterfaceId);

    // Act
    const { status, body } = await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', {
      unassignIpv4: [address],
      assignIpv6: [ipv6InUse],
    });

    // Assert
    expect(status).toBe(HTTP_CONFLICT);
    expect(body).toMatchObject({ error: { code: 'InvalidIPAddress.InUse' } });
    expect(await readAddresses(networkInterfaceId)).toEqual(before);
    expect(before.ipv4).toContainEqual([address, allocationId]);
  });

  it('should take the new addresses back when the automatic IPv6 ones are refused', async () => {
    // Arrange: an interface takes 50 IPv6 addresses, so a named one leaves no room for 50 more
    const networkInterfaceId = await createInterface();
    const before = await readAddresses(networkInterfaceId);
    const named = `${ipv6Prefix}c`;

    // Act
    const { status, body } = await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', {
      assignIpv4Count: 1,
      assignIpv6: [named],
      assignIpv6Count: 50,
    });

    // Assert
    expect(status).toBe(HTTP_BAD_REQUEST);
    expect((body as { error: { message: string } }).error.message).not.toContain('stayed on');
    expect(await readAddresses(networkInterfaceId)).toEqual(before);
    expect(before).toMatchObject({ ipv4: [expect.anything()], ipv6: [] });
  });
});
