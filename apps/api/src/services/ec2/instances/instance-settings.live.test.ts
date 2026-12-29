import { constants, privateDecrypt } from 'node:crypto';
import {
  AllocateHostsCommand,
  CreateKeyPairCommand,
  CreatePlacementGroupCommand,
  DeleteKeyPairCommand,
  DeletePlacementGroupCommand,
  DescribeImagesCommand,
  EC2Client,
  type _InstanceType,
  ReleaseHostsCommand,
  RunInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { PasswordData } from './instance-settings-service.js';
import type { InstanceDetail } from './instances-service.js';

const NAME_PREFIX = 'lc-ec2i-set';
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const LINUX_IMAGE = 'al2023-ami-2023*x86_64';
const WINDOWS_IMAGE = 'Windows_Server-2022-English-Full-Base*';
const TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getSeedClient = factory.provider('ec2-instance-settings-live', (base) => new EC2Client(base));

const keyName = uniqueName(NAME_PREFIX);
const placementGroupName = uniqueName(NAME_PREFIX);
let privateKey = '';
let linuxId = '';
let windowsId = '';

async function send(path: string, method: string, body?: unknown) {
  const response = await app.request(`/api/ec2/instances${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
}

async function getDetail(instanceId: string): Promise<InstanceDetail> {
  return ((await send(`/${instanceId}`, 'GET')).body as { instance: InstanceDetail }).instance;
}

async function waitFor<Value>(
  read: () => Promise<Value>,
  matches: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (matches(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

function waitForState(instanceId: string, state: string): Promise<InstanceDetail> {
  return waitFor(
    () => getDetail(instanceId),
    (instance) => instance.state === state,
  );
}

async function launch(imageName: string, instanceType: _InstanceType): Promise<string> {
  const images = await getSeedClient().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [{ Name: 'name', Values: [imageName] }],
    }),
  );
  const response = await getSeedClient().send(
    new RunInstancesCommand({
      ImageId: images.Images?.[0]?.ImageId,
      InstanceType: instanceType,
      KeyName: keyName,
      MinCount: 1,
      MaxCount: 1,
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: uniqueName(NAME_PREFIX) }] },
      ],
    }),
  );
  return response.Instances?.[0]?.InstanceId ?? '';
}

describeLive('EC2 instance settings (live)', () => {
  beforeAll(async () => {
    const keyPair = await getSeedClient().send(
      new CreateKeyPairCommand({ KeyName: keyName, KeyType: 'rsa' }),
    );
    privateKey = keyPair.KeyMaterial ?? '';
    await getSeedClient().send(
      new CreatePlacementGroupCommand({ GroupName: placementGroupName, Strategy: 'spread' }),
    );
    linuxId = await launch(LINUX_IMAGE, 't3.micro');
    windowsId = await launch(WINDOWS_IMAGE, 't3.medium');
    await waitForState(linuxId, 'running');
    await waitForState(windowsId, 'running');
  }, 60_000);

  afterAll(async () => {
    await send(`/${linuxId}/stop-protection`, 'PUT', { enabled: false });
    await send('/terminate', 'POST', { instanceIds: [linuxId, windowsId] });
    await getSeedClient().send(new DeleteKeyPairCommand({ KeyName: keyName }));
    await getSeedClient().send(new DeletePlacementGroupCommand({ GroupName: placementGroupName }));
  }, 60_000);

  it('should refuse to stop an instance while stop protection is on', async () => {
    // Act
    const enabled = await send(`/${linuxId}/stop-protection`, 'PUT', { enabled: true });
    const stop = await send('/stop', 'POST', { instanceIds: [linuxId] });
    const detail = await getDetail(linuxId);
    await send(`/${linuxId}/stop-protection`, 'PUT', { enabled: false });

    // Assert
    expect(enabled.status).toBe(HTTP_NO_CONTENT);
    expect(stop.body).toMatchObject({ error: { code: 'OperationNotPermitted' } });
    expect(detail).toMatchObject({ state: 'running', stopProtection: true });
  });

  it('should change the CPU credits of a burstable instance', async () => {
    // Arrange
    const before = await getDetail(linuxId);

    // Act
    const response = await send(`/${linuxId}/credit-specification`, 'PUT', {
      cpuCredits: 'standard',
    });

    // Assert
    expect(before.cpuCredits).toBe('unlimited');
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getDetail(linuxId)).cpuCredits).toBe('standard');
  });

  it('should answer a Windows password that the private key decrypts', async () => {
    // Act
    const { passwordData } = (await send(`/${windowsId}/password-data`, 'GET')).body as {
      passwordData: PasswordData;
    };
    const linux = (await send(`/${linuxId}/password-data`, 'GET')).body as {
      passwordData: PasswordData;
    };

    // Assert
    const password = privateDecrypt(
      { key: privateKey, padding: constants.RSA_PKCS1_PADDING },
      Buffer.from(passwordData.encryptedPassword, 'base64'),
    ).toString('utf8');
    expect(password).toMatch(/^[\x21-\x7e]{8,}$/);
    expect(linux.passwordData.encryptedPassword).toBe('');
  });

  it('should keep the settings that need a stopped instance', async () => {
    // Arrange
    const refused = await send(`/${linuxId}/placement`, 'PUT', {
      tenancy: 'dedicated',
      placementGroupName: null,
    });
    await send('/stop', 'POST', { instanceIds: [linuxId] });
    await waitForState(linuxId, 'stopped');

    // Act
    const statuses = [
      await send(`/${linuxId}/placement`, 'PUT', { tenancy: 'default', placementGroupName }),
      await send(`/${linuxId}/maintenance-options`, 'PUT', {
        autoRecovery: 'disabled',
        rebootMigration: 'disabled',
      }),
      await send(`/${linuxId}/hostname-options`, 'PUT', {
        hostnameType: 'resource-name',
        resourceNameDnsARecord: true,
        resourceNameDnsAaaaRecord: false,
      }),
      await send(`/${linuxId}/bandwidth`, 'PUT', { bandwidthWeighting: 'vpc-1' }),
      await send(`/${linuxId}/capacity-reservation`, 'PUT', { preference: 'none' }),
    ].map((response) => response.status);

    // Assert
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(statuses).toEqual(Array.from({ length: 5 }, () => HTTP_NO_CONTENT));
    expect(await getDetail(linuxId)).toMatchObject({
      tenancy: 'default',
      placementGroupName,
      autoRecovery: 'disabled',
      rebootMigration: 'disabled',
      hostnameType: 'resource-name',
      resourceNameDnsARecord: true,
      bandwidthWeighting: 'vpc-1',
      capacityReservationPreference: 'none',
    });
    await send(`/${linuxId}/placement`, 'PUT', { tenancy: 'default', placementGroupName: null });
    expect((await getDetail(linuxId)).placementGroupName).toBeNull();
  });

  it('should change the CPU options of a stopped instance only', async () => {
    // Arrange: the test before this one stopped the instance
    const before = await getDetail(linuxId);

    // Act
    const refused = await send(`/${linuxId}/cpu-options`, 'PUT', {
      coreCount: 3,
      threadsPerCore: 1,
    });
    const changed = await send(`/${linuxId}/cpu-options`, 'PUT', {
      coreCount: 1,
      threadsPerCore: 1,
    });
    const after = await getDetail(linuxId);
    const running = await send(`/${windowsId}/cpu-options`, 'PUT', {
      coreCount: 1,
      threadsPerCore: 1,
    });

    // Assert
    expect(before.cpuOptions).toEqual({ coreCount: 1, threadsPerCore: 2 });
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(changed.status).toBe(HTTP_NO_CONTENT);
    expect(after).toMatchObject({ vcpus: 1, cpuOptions: { coreCount: 1, threadsPerCore: 1 } });
    expect(running.status).toBeGreaterThanOrEqual(HTTP_BAD_REQUEST);
  });

  it('should tie a stopped instance to a Dedicated Host', async () => {
    // Arrange: an instance of its own, because the tenancy cannot go back from host
    const instanceId = await launch(LINUX_IMAGE, 't3.micro');
    const { availabilityZone } = await waitForState(instanceId, 'running');
    const { HostIds: hostIds = [] } = await getSeedClient().send(
      new AllocateHostsCommand({
        InstanceType: 't3.micro',
        AvailabilityZone: availabilityZone ?? '',
        Quantity: 1,
      }),
    );
    await send('/stop', 'POST', { instanceIds: [instanceId] });
    await waitForState(instanceId, 'stopped');
    const placement = { tenancy: 'host', hostId: hostIds[0], affinity: 'host' };

    // Act
    const response = await send(`/${instanceId}/placement`, 'PUT', {
      ...placement,
      placementGroupName: null,
    });
    const detail = await getDetail(instanceId);
    await send('/terminate', 'POST', { instanceIds: [instanceId] });
    await getSeedClient().send(new ReleaseHostsCommand({ HostIds: hostIds }));

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(detail).toMatchObject(placement);
  });
});
