import {
  CreateNatGatewayCommand,
  CreateNetworkInterfaceCommand,
  DeleteNatGatewayCommand,
  DeleteNetworkInterfaceCommand,
  DescribeNatGatewaysCommand,
  DescribeSubnetsCommand,
  EC2Client,
  ReleaseAddressCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ElasticIpSummary } from './elastic-ips-service.js';

const NAME_PREFIX = 'lc-ec2-net-eip';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const OTHER_ACCOUNT_ID = '111122223333';
const DNS_UPDATE_TIMEOUT_MS = 10_000;
const NAT_GATEWAY_TIMEOUT_MS = 20_000;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-elastic-ips-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdAllocationIds = new Set<string>();
let networkInterfaceId = '';
let subnetId = '';
let natGatewayId = '';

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
  subnetId = subnets.Subnets?.[0]?.SubnetId ?? '';
  const created = await getSeedClient().send(
    new CreateNetworkInterfaceCommand({
      SubnetId: subnetId,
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

async function natGatewayState(): Promise<string | undefined> {
  const { NatGateways } = await getSeedClient().send(
    new DescribeNatGatewaysCommand({ NatGatewayIds: [natGatewayId] }),
  );
  return NatGateways?.[0]?.State;
}

async function deleteNatGateway(): Promise<void> {
  await getSeedClient().send(new DeleteNatGatewayCommand({ NatGatewayId: natGatewayId }));
  await vi.waitFor(async () => expect(await natGatewayState()).toBe('deleted'), {
    timeout: NAT_GATEWAY_TIMEOUT_MS,
  });
  natGatewayId = '';
}

afterAll(async () => {
  if (natGatewayId) await deleteNatGateway().catch(() => undefined);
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

  it(
    'should leave an address with its NAT gateway until that is deleted',
    async () => {
      // Arrange
      const allocationId = await allocate(uniqueName(NAME_PREFIX));
      const created = await getSeedClient().send(
        new CreateNatGatewayCommand({ SubnetId: subnetId, AllocationId: allocationId }),
      );
      natGatewayId = created.NatGateway?.NatGatewayId ?? '';
      await vi.waitFor(async () => expect(await natGatewayState()).toBe('available'), {
        timeout: NAT_GATEWAY_TIMEOUT_MS,
      });
      const { associationId } = await getAddress(allocationId);

      // Act
      const disassociated = await send(`/${allocationId}/disassociate`, 'POST', { associationId });
      const moved = await send(`/${allocationId}/associate`, 'POST', {
        networkInterfaceId,
        allowReassociation: true,
      });

      // Assert
      expect([disassociated.status, moved.status]).toEqual([409, 409]);
      expect((await getAddress(allocationId)).associationId).toBe(associationId);
      await deleteNatGateway();
      expect((await getAddress(allocationId)).associationId).toBeNull();
    },
    2 * NAT_GATEWAY_TIMEOUT_MS,
  );

  it('should set a reverse DNS record, apply it and remove it again', async () => {
    // Arrange
    const allocationId = await allocate(uniqueName(NAME_PREFIX));
    const updateRecord = (domainName: string | null) =>
      send(`/${allocationId}/reverse-dns`, 'PUT', { domainName });
    const waitUntilApplied = () =>
      vi.waitFor(
        async () => {
          const address = await getAddress(allocationId);
          expect(address.reverseDnsUpdateStatus).toBeNull();
          return address;
        },
        { timeout: DNS_UPDATE_TIMEOUT_MS, interval: 300 },
      );

    // Act
    const set = await updateRecord('mail.example.com');
    const pending = await getAddress(allocationId);
    const applied = await waitUntilApplied();
    const removed = await updateRecord(null);

    // Assert
    expect(set.status).toBe(HTTP_NO_CONTENT);
    expect(pending.reverseDnsUpdateStatus).toBe('PENDING');
    expect(applied.reverseDnsRecord).toBe('mail.example.com.');
    expect(removed.status).toBe(HTTP_NO_CONTENT);
    expect((await waitUntilApplied()).reverseDnsRecord).toBeNull();
  });

  it('should offer an address to another account and take the offer back', async () => {
    // Arrange
    const allocationId = await allocate(uniqueName(NAME_PREFIX));

    // Act
    const ownAccount = await send(`/${allocationId}/transfer`, 'PUT', {
      accountId: '000000000000',
    });
    const enabled = await send(`/${allocationId}/transfer`, 'PUT', { accountId: OTHER_ACCOUNT_ID });
    const secondOffer = await send(`/${allocationId}/transfer`, 'PUT', {
      accountId: '444455556666',
    });
    const { transfer } = await getAddress(allocationId);
    const disabled = await send(`/${allocationId}/transfer`, 'DELETE');

    // Assert
    expect(enabled.status).toBe(HTTP_NO_CONTENT);
    expect(transfer).toMatchObject({ accountId: OTHER_ACCOUNT_ID, status: 'pending' });
    expect(Date.parse(transfer?.expiresAt ?? '')).toBeGreaterThan(Date.now());
    expect(ownAccount.status).toBe(400);
    expect(secondOffer.status).toBe(409);
    expect(disabled.status).toBe(HTTP_NO_CONTENT);
    expect((await getAddress(allocationId)).transfer).toBeNull();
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
