import {
  CreateSubnetCommand,
  CreateVpcCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeVpcsCommand,
  EC2Client,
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
const WAIT_MS = 10_000;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-network-interface-settings-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdInterfaceIds: string[] = [];
let vpcId = '';
let subnetId = '';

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
});

afterAll(async () => {
  for (const networkInterfaceId of createdInterfaceIds) {
    await send(`/${networkInterfaceId}`, 'DELETE');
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

  it('should add an IPv6 address and IPv6 prefixes, and reset a timeout that is left out', async () => {
    // Arrange
    const networkInterfaceId = await createInterface();

    // Act
    const responses = [
      await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', { assignIpv6Count: 1 }),
      await send(`/${networkInterfaceId}/ipv6-prefixes`, 'POST', { count: 1 }),
      await send(`/${networkInterfaceId}`, 'PATCH', {
        idleTimeouts: { tcpEstablished: 600, udp: 45 },
      }),
      await send(`/${networkInterfaceId}`, 'PATCH', {
        idleTimeouts: { tcpEstablished: 600, udpStream: 90 },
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
      udp: null,
    });
  });
});
