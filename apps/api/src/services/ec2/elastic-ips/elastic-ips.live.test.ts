import {
  CreateNetworkInterfaceCommand,
  DeleteNetworkInterfaceCommand,
  DescribeSubnetsCommand,
  EC2Client,
  ReleaseAddressCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ElasticIpSummary } from './elastic-ips-service.js';

const NAME_PREFIX = 'lc-ec2-net-eip';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-elastic-ips-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdAllocationIds = new Set<string>();
let networkInterfaceId = '';

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/elastic-ips${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getAddress(allocationId: string): Promise<ElasticIpSummary> {
  const response = await send(`/${allocationId}`, 'GET');
  expect(response.status).toBe(200);
  return ((await response.json()) as { address: ElasticIpSummary }).address;
}

async function allocate(name: string): Promise<string> {
  const response = await send('', 'POST', {
    networkBorderGroup: 'us-east-1',
    tags: [{ key: 'Name', value: name }],
  });
  expect(response.status).toBe(HTTP_CREATED);
  const { address } = (await response.json()) as { address: { allocationId: string } };
  createdAllocationIds.add(address.allocationId);
  return address.allocationId;
}

beforeAll(async () => {
  // An unattached network interface is enough of a target, so no instance is needed
  const subnets = await getSeedClient().send(
    new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
  );
  const created = await getSeedClient().send(
    new CreateNetworkInterfaceCommand({
      SubnetId: subnets.Subnets?.[0]?.SubnetId,
      TagSpecifications: [
        {
          ResourceType: 'network-interface',
          Tags: [{ Key: 'Name', Value: uniqueName(NAME_PREFIX) }],
        },
      ],
    }),
  );
  networkInterfaceId = created.NetworkInterface?.NetworkInterfaceId ?? '';
});

afterAll(async () => {
  for (const allocationId of createdAllocationIds) {
    await getSeedClient()
      .send(new ReleaseAddressCommand({ AllocationId: allocationId }))
      .catch(() => undefined);
  }
  if (networkInterfaceId) {
    await getSeedClient()
      .send(new DeleteNetworkInterfaceCommand({ NetworkInterfaceId: networkInterfaceId }))
      .catch(() => undefined);
  }
});

describeLive('EC2 Elastic IP addresses against the emulator', () => {
  it('should allocate a tagged address and list it', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);

    // Act
    const allocationId = await allocate(name);

    // Assert
    expect(await getAddress(allocationId)).toMatchObject({
      name,
      domain: 'vpc',
      networkBorderGroup: 'us-east-1',
      associationId: null,
    });
    const list = (await (await send('', 'GET')).json()) as { addresses: ElasticIpSummary[] };
    expect(list.addresses.map((address) => address.allocationId)).toContain(allocationId);
  });

  it('should associate to a network interface, refuse release while in use, then release', async () => {
    // Arrange
    const allocationId = await allocate(uniqueName(NAME_PREFIX));

    // Act
    const associated = await send(`/${allocationId}/associate`, 'POST', { networkInterfaceId });
    const { associationId } = (await associated.json()) as { associationId: string };
    const whileInUse = await send(`/${allocationId}`, 'DELETE');
    const disassociated = await send(`/${allocationId}/disassociate`, 'POST', { associationId });
    const released = await send(`/${allocationId}`, 'DELETE');

    // Assert
    expect(associated.status).toBe(200);
    expect(associationId).toMatch(/^eipassoc-/);
    expect(whileInUse.status).toBe(409);
    expect(await whileInUse.json()).toMatchObject({ error: { code: 'InvalidIPAddress.InUse' } });
    expect(disassociated.status).toBe(HTTP_NO_CONTENT);
    expect(released.status).toBe(HTTP_NO_CONTENT);
    createdAllocationIds.delete(allocationId);
    expect((await send(`/${allocationId}`, 'GET')).status).toBe(404);
  });

  it('should show the association on the address while it lasts', async () => {
    // Arrange
    const allocationId = await allocate(uniqueName(NAME_PREFIX));

    // Act
    const associated = await send(`/${allocationId}/associate`, 'POST', { networkInterfaceId });
    const address = await getAddress(allocationId);

    // Assert
    expect(associated.status).toBe(200);
    expect(address.networkInterfaceId).toBe(networkInterfaceId);
    expect(address.associationId).toMatch(/^eipassoc-/);
    expect(address.privateIpAddress).not.toBeNull();
    await send(`/${allocationId}/disassociate`, 'POST', { associationId: address.associationId });
  });
});
