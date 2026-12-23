import {
  DescribeImagesCommand,
  EC2Client,
  ReleaseHostsCommand,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { DedicatedHost } from './dedicated-hosts-service.js';

const NAME_PREFIX = 'lc-ec2i-host';
const TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 500;
const TEST_TIMEOUT_MS = 60_000;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-dedicated-hosts-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const hostIds = new Set<string>();
const instanceIds = new Set<string>();

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/ec2/dedicated-hosts${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

async function getHost(hostId: string): Promise<DedicatedHost> {
  const { body } = await send(`/${hostId}`);
  return (body as { dedicatedHost: DedicatedHost }).dedicatedHost;
}

async function allocate(overrides: Record<string, unknown> = {}): Promise<string[]> {
  const { status, body } = await send('', 'POST', {
    availabilityZone: 'us-east-1a',
    quantity: 1,
    autoPlacement: false,
    hostRecovery: false,
    hostMaintenance: true,
    amdSevSnp: false,
    tags: [{ key: 'Name', value: uniqueName(NAME_PREFIX) }],
    ...overrides,
  });
  expect(status).toBe(201);
  const ids = (body as { hostIds: string[] }).hostIds;
  for (const id of ids) hostIds.add(id);
  return ids;
}

async function until(isDone: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (!(await isDone()) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function terminate(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await getSeedClient().send(new TerminateInstancesCommand({ InstanceIds: ids }));
}

afterAll(async () => {
  await terminate([...instanceIds]).catch(() => undefined);
  const ids = [...hostIds];
  if (ids.length === 0) return;
  // An occupied host is not released, so this waits for the terminated instances to leave
  await until(async () => {
    const hosts = await Promise.all(ids.map(getHost));
    return hosts.every((host) => host.instances.length === 0);
  });
  await getSeedClient()
    .send(new ReleaseHostsCommand({ HostIds: ids }))
    .catch(() => undefined);
});

describeLive('EC2 dedicated hosts against the emulator', () => {
  it('should allocate hosts for a type, change one and release it', async () => {
    // Arrange
    const [hostId = '', otherId = ''] = await allocate({ instanceType: 't3.micro', quantity: 2 });

    // Act
    const created = await getHost(hostId);
    const changed = await send(`/${hostId}`, 'PATCH', {
      autoPlacement: true,
      hostRecovery: true,
      hostMaintenance: false,
      instanceFamily: 't3',
    });
    const afterChange = await getHost(hostId);
    const released = await send(`/${hostId}`, 'DELETE');
    const afterRelease = await getHost(hostId);

    // Assert
    expect(otherId).toMatch(/^h-/);
    expect(created).toMatchObject({
      state: 'available',
      availabilityZone: 'us-east-1a',
      instanceFamily: 't3',
      instanceType: 't3.micro',
      autoPlacement: false,
      hostRecovery: false,
      hostMaintenance: true,
    });
    expect(changed.status).toBe(204);
    expect(afterChange).toMatchObject({
      instanceType: null,
      autoPlacement: true,
      hostRecovery: true,
      hostMaintenance: false,
    });
    expect(afterChange.capacity.length).toBeGreaterThan(1);
    expect(released.status).toBe(204);
    // A released host stays listed
    expect(afterRelease.state).toBe('released');
    expect(afterRelease.releaseTime).not.toBeNull();
  });

  it('should keep AMD SEV-SNP of a host', async () => {
    const [hostId = ''] = await allocate({ instanceType: 'm6a.large', amdSevSnp: true });

    expect((await getHost(hostId)).amdSevSnp).toBe(true);
  });

  it('should refuse another instance family', async () => {
    const [hostId = ''] = await allocate({ instanceFamily: 't3' });

    const { status, body } = await send(`/${hostId}`, 'PATCH', { instanceFamily: 'm5' });

    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: 'InvalidParameterValue' } });
  });

  it('should answer 404 for a missing host', async () => {
    const { status } = await send('/h-0123456789abcdef0');

    expect(status).toBe(404);
  });

  it(
    'should show the instance that runs on a host and keep the host while it does',
    async () => {
      // Arrange
      const [hostId = ''] = await allocate({ instanceType: 't3.micro' });
      const before = await getHost(hostId);
      const client = getSeedClient();
      const { Images: images = [] } = await client.send(
        new DescribeImagesCommand({
          Owners: ['amazon'],
          Filters: [{ Name: 'name', Values: ['al2023-ami-2023*x86_64'] }],
        }),
      );
      const { Instances: launched = [] } = await client.send(
        new RunInstancesCommand({
          ImageId: images[0]?.ImageId,
          InstanceType: 't3.micro',
          MinCount: 1,
          MaxCount: 1,
          Placement: { Tenancy: 'host', HostId: hostId, AvailabilityZone: 'us-east-1a' },
        }),
      );
      const instanceId = launched[0]?.InstanceId ?? '';
      instanceIds.add(instanceId);

      // Act
      const occupied = await getHost(hostId);
      const refused = await send(`/${hostId}`, 'DELETE');
      await terminate([instanceId]);
      await until(async () => (await getHost(hostId)).instances.length === 0);
      const released = await send(`/${hostId}`, 'DELETE');

      // Assert
      expect(occupied.instances).toEqual([{ instanceId, instanceType: 't3.micro' }]);
      expect(occupied.capacity[0]?.available).toBe((before.capacity[0]?.available ?? 0) - 1);
      expect(refused.status).toBe(400);
      expect(refused.body).toMatchObject({ error: { code: 'InvalidHost.Occupied' } });
      expect(released.status).toBe(204);
    },
    TEST_TIMEOUT_MS,
  );
});
