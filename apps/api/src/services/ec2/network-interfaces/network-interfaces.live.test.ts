import {
  AssignPrivateIpAddressesCommand,
  DeleteNetworkInterfaceCommand,
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeSubnetsCommand,
  DetachVolumeCommand,
  EC2Client,
  type Instance,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import {
  describeLive,
  emulatorAvailable,
  liveApp,
  uniqueName,
} from '../../../test/live-emulator.js';
import type { InstanceOption, NetworkInterfaceSummary } from './network-interfaces-service.js';

const NAME_PREFIX = 'lc-ec2-net-eni';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
// t3.micro is offered in us-east-1a and us-east-1b only
const INSTANCE_TYPE = 't3.micro';
const INSTANCE_ZONE = 'us-east-1a';
const POLL_INTERVAL_MS = 250;
const POLL_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 60_000;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-network-interfaces-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdInterfaceIds = new Set<string>();
let subnetId = '';
let instanceId = '';

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/network-interfaces${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getInterface(networkInterfaceId: string): Promise<NetworkInterfaceSummary> {
  const response = await send(`/${networkInterfaceId}`, 'GET');
  expect(response.status).toBe(200);
  return ((await response.json()) as { networkInterface: NetworkInterfaceSummary })
    .networkInterface;
}

async function waitFor<Value>(read: () => Promise<Value>, done: (value: Value) => boolean) {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > deadline) throw new Error('Timed out waiting for the emulator');
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function describeInstance(id: string): Promise<Instance | undefined> {
  const response = await getSeedClient().send(new DescribeInstancesCommand({ InstanceIds: [id] }));
  return response.Reservations?.[0]?.Instances?.[0];
}

async function createInterface(body: Record<string, unknown> = {}): Promise<string> {
  const response = await send('', 'POST', { subnetId, ...body });
  expect(response.status).toBe(HTTP_CREATED);
  const { networkInterface } = (await response.json()) as {
    networkInterface: { networkInterfaceId: string };
  };
  createdInterfaceIds.add(networkInterface.networkInterfaceId);
  return networkInterface.networkInterfaceId;
}

/** Terminates the instance and deletes the root volume the emulator leaves behind. */
async function terminateInstance(id: string): Promise<void> {
  await getSeedClient().send(new TerminateInstancesCommand({ InstanceIds: [id] }));
  const terminated = await waitFor(
    () => describeInstance(id),
    (instance) => instance?.State?.Name === 'terminated',
  );
  const volumeIds = (terminated?.BlockDeviceMappings ?? []).flatMap(
    (mapping) => mapping.Ebs?.VolumeId ?? [],
  );
  for (const volumeId of volumeIds) {
    await getSeedClient()
      .send(new DetachVolumeCommand({ VolumeId: volumeId, Force: true }))
      .catch(() => undefined);
  }
  for (const volumeId of volumeIds) {
    await waitFor(
      () =>
        getSeedClient()
          .send(new DeleteVolumeCommand({ VolumeId: volumeId }))
          .then(() => true)
          .catch(() => false),
      Boolean,
    );
  }
}

beforeAll(async () => {
  if (!emulatorAvailable) return;
  const subnets = await getSeedClient().send(
    new DescribeSubnetsCommand({
      Filters: [
        { Name: 'default-for-az', Values: ['true'] },
        { Name: 'availability-zone', Values: [INSTANCE_ZONE] },
      ],
    }),
  );
  subnetId = subnets.Subnets?.[0]?.SubnetId ?? '';
  const images = await getSeedClient().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'architecture', Values: ['x86_64'] },
        { Name: 'name', Values: ['al2023-ami-2023*'] },
      ],
    }),
  );
  const launched = await getSeedClient().send(
    new RunInstancesCommand({
      ImageId: images.Images?.[0]?.ImageId,
      InstanceType: INSTANCE_TYPE,
      MinCount: 1,
      MaxCount: 1,
      SubnetId: subnetId,
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: uniqueName(NAME_PREFIX) }] },
      ],
    }),
  );
  instanceId = launched.Instances?.[0]?.InstanceId ?? '';
  await waitFor(
    () => describeInstance(instanceId),
    (instance) => instance?.State?.Name === 'running',
  );
}, TEST_TIMEOUT_MS);

afterAll(async () => {
  if (instanceId) await terminateInstance(instanceId);
  for (const networkInterfaceId of createdInterfaceIds) {
    await getSeedClient()
      .send(new DeleteNetworkInterfaceCommand({ NetworkInterfaceId: networkInterfaceId }))
      .catch(() => undefined);
  }
}, TEST_TIMEOUT_MS);

describeLive('EC2 network interfaces against the emulator', () => {
  it('should create an interface with a description and tags and change its attributes', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    const networkInterfaceId = await createInterface({
      description: 'live test',
      tags: [{ key: 'Name', value: name }],
    });

    // Act
    const changes = await Promise.all([
      send(`/${networkInterfaceId}`, 'PATCH', { description: 'changed' }),
      send(`/${networkInterfaceId}`, 'PATCH', { sourceDestCheck: false }),
    ]);

    // Assert
    expect(changes.map((response) => response.status)).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect(await getInterface(networkInterfaceId)).toMatchObject({
      name,
      description: 'changed',
      sourceDestCheck: false,
      status: 'available',
      attachment: null,
      subnetId,
    });
  });

  it('should swap secondary addresses, and change nothing when a part is refused', async () => {
    // Arrange
    const networkInterfaceId = await createInterface();
    const added = await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', { assignIpv4Count: 1 });
    const [first = ''] = (await getInterface(networkInterfaceId)).secondaryPrivateIpAddresses;

    // Act
    const swapped = await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', {
      unassignIpv4: [first],
      assignIpv4Count: 2,
    });
    const afterSwap = (await getInterface(networkInterfaceId)).secondaryPrivateIpAddresses;
    // The default subnet has no IPv6 range
    const refused = await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', {
      unassignIpv4: afterSwap,
      assignIpv6Count: 1,
    });

    // Assert
    expect(added.status).toBe(HTTP_NO_CONTENT);
    expect(swapped.status).toBe(HTTP_NO_CONTENT);
    expect(afterSwap).toHaveLength(2);
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect((await getInterface(networkInterfaceId)).secondaryPrivateIpAddresses.sort()).toEqual(
      afterSwap.sort(),
    );
  });

  it('should replace an address on an interface that has as many as it can take', async () => {
    // Arrange: a t3.micro takes one secondary address on an interface
    const primaryId = (await describeInstance(instanceId))?.NetworkInterfaces?.[0]
      ?.NetworkInterfaceId as string;
    await send(`/${primaryId}/ip-addresses`, 'PUT', { assignIpv4Count: 1 });
    const [first = ''] = (await getInterface(primaryId)).secondaryPrivateIpAddresses;
    const { privateIpAddress } = await getInterface(primaryId);
    const wanted = privateIpAddress?.replace(/\d+$/, '201') ?? '';

    // Act
    const swapped = await send(`/${primaryId}/ip-addresses`, 'PUT', {
      unassignIpv4: [first],
      assignIpv4: [wanted],
    });
    const afterSwap = (await getInterface(primaryId)).secondaryPrivateIpAddresses;
    const tooMany = await send(`/${primaryId}/ip-addresses`, 'PUT', { assignIpv4Count: 1 });
    await send(`/${primaryId}/ip-addresses`, 'PUT', { unassignIpv4: [wanted] });

    // Assert
    expect(swapped.status).toBe(HTTP_NO_CONTENT);
    expect(afterSwap).toEqual([wanted]);
    expect(tooMany.status).toBe(HTTP_BAD_REQUEST);
    expect((await getInterface(primaryId)).secondaryPrivateIpAddresses).toEqual([]);
  });

  it('should put moved addresses back and keep the ones it had when a part is refused', async () => {
    // Arrange: one address on each interface, assigned through the SDK
    const networkInterfaceId = await createInterface();
    const otherInterfaceId = await createInterface();
    for (const id of [networkInterfaceId, otherInterfaceId]) {
      await getSeedClient().send(
        new AssignPrivateIpAddressesCommand({
          NetworkInterfaceId: id,
          SecondaryPrivateIpAddressCount: 1,
        }),
      );
    }
    const addressesOf = async (id: string) => (await getInterface(id)).secondaryPrivateIpAddresses;
    const own = await addressesOf(networkInterfaceId);
    const others = await addressesOf(otherInterfaceId);

    // Act: the default subnet has no IPv6 range, so the last part is refused
    const refused = await send(`/${networkInterfaceId}/ip-addresses`, 'PUT', {
      assignIpv4: [...own, ...others],
      assignIpv6Count: 1,
      allowReassignment: true,
    });

    // Assert
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(await addressesOf(networkInterfaceId)).toEqual(own);
    expect(await addressesOf(otherInterfaceId)).toEqual(others);
  });

  it('should change the ENA settings and the public hostname type of an attached interface', async () => {
    // Arrange
    const primaryId = (await describeInstance(instanceId))?.NetworkInterfaces?.[0]
      ?.NetworkInterfaceId as string;

    // Act
    const statuses: number[] = [];
    for (const change of [
      { enaExpress: { enabled: true, udpEnabled: true } },
      { enaQueueCount: 2 },
      { publicHostnameType: 'public-ipv4-dns-name' },
    ]) {
      statuses.push((await send(`/${primaryId}`, 'PATCH', change)).status);
    }
    const changed = await getInterface(primaryId);
    const reset = await send(`/${primaryId}`, 'PATCH', { enaQueueCount: null });

    // Assert
    expect(statuses).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect(changed).toMatchObject({
      publicHostnameType: 'public-ipv4-dns-name',
      attachment: {
        enaExpress: true,
        enaExpressUdp: true,
        enaQueueCount: 2,
        deleteOnTermination: true,
      },
    });
    expect(reset.status).toBe(HTTP_NO_CONTENT);
    expect((await getInterface(primaryId)).attachment?.enaQueueCount).toBeNull();
  });

  it('should offer the running instance with its private address', async () => {
    // Act
    const response = await send('/instance-options', 'GET');

    // Assert
    const { instances } = (await response.json()) as { instances: InstanceOption[] };
    const option = instances.find((instance) => instance.instanceId === instanceId);
    expect(option).toMatchObject({ availabilityZone: INSTANCE_ZONE, state: 'running' });
    expect(option?.privateIpAddresses.length).toBeGreaterThan(0);
  });

  it(
    'should not detach an interface that was attached again after the page loaded',
    async () => {
      // Arrange
      const networkInterfaceId = await createInterface();
      const attach = async () => {
        await send(`/${networkInterfaceId}/attach`, 'POST', { instanceId });
        const attached = await waitFor(
          () => getInterface(networkInterfaceId),
          (networkInterface) => networkInterface.attachment?.status === 'attached',
        );
        return attached.attachment?.attachmentId;
      };
      const detach = async (attachmentId: string | undefined) =>
        send(`/${networkInterfaceId}/detach`, 'POST', { attachmentId, force: false });
      const isAvailable = () =>
        waitFor(
          () => getInterface(networkInterfaceId),
          (networkInterface) => networkInterface.status === 'available',
        );
      const loadedAttachmentId = await attach();
      await detach(loadedAttachmentId);
      await isAvailable();
      const currentAttachmentId = await attach();

      // Act
      const stale = await detach(loadedAttachmentId);
      const { attachment } = await getInterface(networkInterfaceId);
      await detach(currentAttachmentId);
      await isAvailable();

      // Assert
      expect(stale.status).toBeGreaterThanOrEqual(HTTP_BAD_REQUEST);
      expect(attachment).toMatchObject({
        attachmentId: currentAttachmentId,
        status: 'attached',
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should attach to the instance at the next device index, refuse delete, then detach',
    async () => {
      // Arrange
      const networkInterfaceId = await createInterface();

      // Act
      const attached = await send(`/${networkInterfaceId}/attach`, 'POST', { instanceId });
      const inUse = await waitFor(
        () => getInterface(networkInterfaceId),
        (networkInterface) => networkInterface.attachment?.status === 'attached',
      );
      const deleteWhileAttached = await send(`/${networkInterfaceId}`, 'DELETE');
      const terminationBehavior = await send(`/${networkInterfaceId}`, 'PATCH', {
        deleteOnTermination: true,
      });
      const detached = await send(`/${networkInterfaceId}/detach`, 'POST', {
        attachmentId: inUse.attachment?.attachmentId,
        force: false,
      });
      const available = await waitFor(
        () => getInterface(networkInterfaceId),
        (networkInterface) => networkInterface.status === 'available',
      );
      const deleted = await send(`/${networkInterfaceId}`, 'DELETE');

      // Assert
      expect(attached.status).toBe(200);
      expect(inUse.attachment).toMatchObject({ instanceId, deviceIndex: 1 });
      expect(deleteWhileAttached.status).toBe(400);
      expect(terminationBehavior.status).toBe(HTTP_NO_CONTENT);
      expect(detached.status).toBe(HTTP_NO_CONTENT);
      expect(available.attachment).toBeNull();
      expect(deleted.status).toBe(HTTP_NO_CONTENT);
      createdInterfaceIds.delete(networkInterfaceId);
      expect((await send(`/${networkInterfaceId}`, 'GET')).status).toBe(404);
    },
    TEST_TIMEOUT_MS,
  );
});
