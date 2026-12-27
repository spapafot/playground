import { generateKeyPairSync } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AutoSnapshot } from '../auto-snapshots/auto-snapshots-service.js';
import type { InstanceSnapshotSummary } from './instance-snapshots-service.js';
import type {
  FirewallRuleState,
  InstanceAccessInfo,
  InstanceDetail,
  InstanceOperation,
  InstanceSummary,
} from './instances-service.js';
import type { KeyPairSummary } from './key-pairs-service.js';
import type { StaticIpSummary } from './static-ips-service.js';

const NAME_PREFIX = 'lc-ls-inst';
const BASE = '/api/lightsail';
const POLL_INTERVAL_MS = 200;
const STATE_TIMEOUT_MS = 10_000;

const app = liveApp();
const created = {
  instances: [] as string[],
  keyPairs: [] as string[],
  staticIps: [] as string[],
  snapshots: [] as string[],
  usedDefaultKeyPair: false,
};

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

async function getInstance(name: string): Promise<InstanceDetail> {
  return (await readJson<{ instance: InstanceDetail }>(`/instances/${name}`)).instance;
}

async function waitFor<Resource extends { state: string }>(
  read: () => Promise<Resource>,
  state: string,
): Promise<Resource> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const resource = await read();
    if (resource.state === state || Date.now() > deadline) return resource;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

function waitForState(name: string, state: string): Promise<InstanceDetail> {
  return waitFor(() => getInstance(name), state);
}

async function getSnapshot(name: string): Promise<InstanceSnapshotSummary> {
  return (
    await readJson<{ instanceSnapshot: InstanceSnapshotSummary }>(`/instance-snapshots/${name}`)
  ).instanceSnapshot;
}

async function createInstance(body: Record<string, unknown>): Promise<InstanceSummary[]> {
  const response = await send('/instances', 'POST', body);
  const result = (await response.json()) as { instances: InstanceSummary[] };
  expect(response.status, JSON.stringify(result)).toBe(201);
  created.instances.push(...result.instances.map((instance) => instance.name));
  return result.instances;
}

/** An ssh-rsa public key as one OpenSSH line, for the import route. */
function openSshRsaLine(): string {
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  const part = (value: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(value.length);
    return Buffer.concat([length, value]);
  };
  const key = Buffer.concat([
    part(Buffer.from('ssh-rsa')),
    part(Buffer.from(jwk.e ?? '', 'base64url')),
    part(Buffer.concat([Buffer.from([0]), Buffer.from(jwk.n ?? '', 'base64url')])),
  ]).toString('base64');
  return `ssh-rsa ${key} lc-ls-inst@test`;
}

afterAll(async () => {
  for (const name of created.instances)
    await send(`/instances/${name}?forceDeleteAddOns=true`, 'DELETE');
  for (const name of created.snapshots) await send(`/instance-snapshots/${name}`, 'DELETE');
  for (const name of created.staticIps) {
    await send(`/static-ips/${name}/detach`, 'POST');
    await send(`/static-ips/${name}`, 'DELETE');
  }
  for (const name of created.keyPairs) await send(`/key-pairs/${name}`, 'DELETE');
  if (created.usedDefaultKeyPair) await send('/key-pairs/LightsailDefaultKeyPair', 'DELETE');
});

describeLive('Lightsail instances against the emulator', () => {
  it('should create, stop, start, reboot and delete an instance with its settings', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);

    // Act
    const [pending] = await createInstance({
      instanceNames: [name],
      availabilityZone: 'us-east-1b',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
      userData: 'echo hello',
      tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
      automaticSnapshots: true,
      snapshotTimeOfDay: '23:00',
    });
    const running = await waitForState(name, 'running');
    const stopResponse = await send(`/instances/${name}/stop`, 'POST');
    const stopped = await waitForState(name, 'stopped');
    const rebootWhileStopped = await send(`/instances/${name}/reboot`, 'POST');
    const startResponse = await send(`/instances/${name}/start`, 'POST');
    await waitForState(name, 'running');
    const rebootResponse = await send(`/instances/${name}/reboot`, 'POST');
    const { operations } = await readJson<{ operations: InstanceOperation[] }>(
      `/instances/${name}/operations`,
    );
    const unforcedDelete = await send(`/instances/${name}`, 'DELETE');
    const deleteResponse = await send(`/instances/${name}?forceDeleteAddOns=true`, 'DELETE');
    const afterDelete = await send(`/instances/${name}`);

    // Assert
    expect(pending?.state).toBe('pending');
    expect(running).toMatchObject({
      state: 'running',
      location: { availabilityZone: 'us-east-1b' },
      ipAddressType: 'dualstack',
      username: 'ubuntu',
      sshKeyName: 'LightsailDefaultKeyPair',
      addOns: [{ name: 'AutoSnapshot', status: 'Enabled', snapshotTimeOfDay: '23:00' }],
      tags: [
        { key: 'env', value: 'dev' },
        { key: 'solo', value: null },
      ],
    });
    expect(running.disks[0]).toMatchObject({ path: '/dev/xvda', isSystemDisk: true });
    const openPorts = running.ports.map((port) => port.fromPort);
    expect(openPorts.sort((first, second) => first - second)).toEqual([22, 80]);
    expect([stopResponse.status, startResponse.status, rebootResponse.status]).toEqual([
      204, 204, 204,
    ]);
    expect(stopped.state).toBe('stopped');
    expect(rebootWhileStopped.status).toBe(409);
    expect(operations[0]?.operationType).toBe('RebootInstance');
    expect(operations.map((operation) => operation.operationType)).toContain('CreateInstance');
    // The automatic snapshots add-on blocks a delete that does not force it
    expect(unforcedDelete.status).toBe(400);
    expect(deleteResponse.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should refuse a Windows blueprint on a Linux size, which the emulator would accept', async () => {
    // Act
    const response = await send('/instances', 'POST', {
      instanceNames: [uniqueName(NAME_PREFIX)],
      availabilityZone: 'us-east-1a',
      blueprintId: 'windows_server_2022',
      bundleId: 'nano_3_0',
    });

    // Assert
    expect(response.status).toBe(400);
  });

  it('should create an instance without a public IPv4 address on an IPv6-only plan', async () => {
    // Arrange
    const [name, refusedName] = [uniqueName(NAME_PREFIX), uniqueName(NAME_PREFIX)];
    const plan = { availabilityZone: 'us-east-1a', bundleId: 'small_ipv6_3_0' };

    // Act
    await createInstance({ ...plan, instanceNames: [name], blueprintId: 'debian_12' });
    const running = await waitForState(name, 'running');
    const refused = await send('/instances', 'POST', {
      ...plan,
      instanceNames: [refusedName],
      blueprintId: 'wordpress',
    });

    // Assert
    expect(running).toMatchObject({ ipAddressType: 'ipv6', publicIpAddress: null });
    expect(running.ipv6Addresses).toHaveLength(1);
    expect(refused.status).toBe(400);
  });

  it('should turn IPv6 off and on, and change to IPv6-only and back', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createInstance({
      instanceNames: [name],
      availabilityZone: 'us-east-1a',
      blueprintId: 'debian_12',
      bundleId: 'nano_3_0',
    });
    await waitForState(name, 'running');
    const change = async (ipAddressType: string, loaded: string) =>
      (await send(`/instances/${name}/ip-address-type`, 'PUT', { ipAddressType, loaded })).status;
    const readTypes = async () => {
      const { ipAddressType, publicIpAddress, ipv6Addresses } = await getInstance(name);
      return [ipAddressType, publicIpAddress !== null, ipv6Addresses.length > 0];
    };

    // Act
    const statuses = [await change('ipv4', 'dualstack')];
    const ipv4Only = await readTypes();
    statuses.push(await change('ipv6', 'ipv4'));
    const ipv6Only = await readTypes();
    const outdated = await change('ipv4', 'dualstack');
    statuses.push(await change('dualstack', 'ipv6'));
    const dualStack = await readTypes();

    // Assert
    expect(statuses).toEqual([204, 204, 204]);
    expect(outdated).toBe(409);
    expect(ipv4Only).toEqual(['ipv4', true, false]);
    expect(ipv6Only).toEqual(['ipv6', false, true]);
    expect(dualStack).toEqual(['dualstack', true, true]);
  });

  it('should change the firewall after the instance lost its IPv6 or its IPv4 address', async () => {
    // Arrange: a new instance opens 22 and 80 for both families
    const name = uniqueName(NAME_PREFIX);
    await createInstance({
      instanceNames: [name],
      availabilityZone: 'us-east-1a',
      blueprintId: 'debian_12',
      bundleId: 'nano_3_0',
    });
    await waitForState(name, 'running');
    const readRules = async () =>
      (await readJson<{ ports: FirewallRuleState[] }>(`/instances/${name}/ports`)).ports.map(
        (rule) => ({ ...rule, state: undefined }),
      );
    const changeType = (ipAddressType: string) =>
      send(`/instances/${name}/ip-address-type`, 'PUT', { ipAddressType });
    const open = async (sources: Record<string, string[]>) => {
      const loaded = await readRules();
      const added = { protocol: 'tcp', fromPort: 443, toPort: 443, ...sources };
      const { status } = await send(`/instances/${name}/ports`, 'PUT', {
        ports: [...loaded, added],
        loaded,
      });
      const ports = (await readRules()).map((rule) => [
        rule.fromPort,
        rule.cidrs.length + rule.cidrListAliases.length > 0,
        rule.ipv6Cidrs.length > 0,
      ]);
      return { status, ports };
    };
    const connectRule = { cidrs: ['0.0.0.0/0'], cidrListAliases: ['lightsail-connect'] };

    // Act
    await changeType('ipv4');
    const withoutIpv6 = await open(connectRule);
    await changeType('dualstack');
    await open({ ipv6Cidrs: ['::/0'] });
    await changeType('ipv6');
    const withoutIpv4 = await open({ ipv6Cidrs: ['2001:db8::/32'] });

    // Assert
    expect(withoutIpv6).toEqual({
      status: 204,
      ports: [
        [22, true, false],
        [80, true, false],
        [443, true, false],
      ],
    });
    expect(withoutIpv4).toEqual({ status: 204, ports: [[443, false, true]] });
  });

  it('should replace the firewall, read access details and switch automatic snapshots', async () => {
    // Arrange
    const name = uniqueName(NAME_PREFIX);
    await createInstance({
      instanceNames: [name],
      availabilityZone: 'us-east-1a',
      blueprintId: 'amazon_linux_2023',
      bundleId: 'nano_3_0',
    });
    await waitForState(name, 'running');

    // Act
    const putResponse = await send(`/instances/${name}/ports`, 'PUT', {
      ports: [
        { protocol: 'tcp', fromPort: 22, toPort: 22, cidrs: ['10.0.0.0/8'] },
        { protocol: 'icmpv6', fromPort: -1, toPort: -1, ipv6Cidrs: ['::/0'] },
      ],
    });
    const { ports } = await readJson<{ ports: FirewallRuleState[] }>(`/instances/${name}/ports`);
    // A form that was opened before 443 was opened elsewhere takes nothing else back
    const opened = ports.map((rule) => ({ ...rule, state: undefined }));
    const httpsRule = {
      protocol: 'tcp',
      fromPort: 443,
      toPort: 443,
      cidrs: ['0.0.0.0/0'],
      ipv6Cidrs: [],
      cidrListAliases: [],
    };
    await send(`/instances/${name}/ports`, 'PUT', {
      ports: [...opened, httpsRule],
      loaded: opened,
    });
    const removeResponse = await send(`/instances/${name}/ports`, 'PUT', {
      ports: opened.filter((rule) => rule.fromPort !== 22),
      loaded: opened,
    });
    // The rule for 22 is gone, so a form that still shows it cannot open it at another port
    const outdatedResponse = await send(`/instances/${name}/ports`, 'PUT', {
      ports: opened.map((rule) =>
        rule.fromPort === 22 ? { ...rule, fromPort: 2222, toPort: 2222 } : rule,
      ),
      loaded: opened,
    });
    const { ports: portsAfter } = await readJson<{ ports: FirewallRuleState[] }>(
      `/instances/${name}/ports`,
    );
    const { accessDetails } = await readJson<{ accessDetails: InstanceAccessInfo }>(
      `/instances/${name}/access-details`,
    );
    const enableResponse = await send(`/instances/${name}/auto-snapshot`, 'PUT', {
      enabled: true,
      snapshotTimeOfDay: '04:00',
    });
    const enabled = await getInstance(name);
    const outdatedTimeResponse = await send(`/instances/${name}/auto-snapshot`, 'PUT', {
      enabled: true,
      snapshotTimeOfDay: '05:00',
      loaded: { enabled: true, snapshotTimeOfDay: '03:00' },
    });
    const { autoSnapshots } = await readJson<{ autoSnapshots: AutoSnapshot[] }>(
      `/instances/${name}/auto-snapshots`,
    );
    const disableResponse = await send(`/instances/${name}/auto-snapshot`, 'PUT', {
      enabled: false,
    });
    const disabled = await getInstance(name);

    // Assert
    expect(putResponse.status).toBe(204);
    expect(ports).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ protocol: 'tcp', fromPort: 22, cidrs: ['10.0.0.0/8'] }),
        expect.objectContaining({ protocol: 'icmpv6', ipv6Cidrs: ['::/0'] }),
      ]),
    );
    expect(ports).toHaveLength(2);
    expect(removeResponse.status).toBe(204);
    expect(outdatedResponse.status).toBe(409);
    expect(portsAfter.map((port) => port.fromPort).sort()).toEqual([-1, 443]);
    expect(accessDetails).toMatchObject({ instanceName: name, protocol: 'ssh' });
    expect(accessDetails.username).toBeTruthy();
    expect(accessDetails.ipAddress).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
    expect(JSON.stringify(accessDetails)).not.toContain('PRIVATE KEY');
    expect([enableResponse.status, disableResponse.status]).toEqual([204, 204]);
    expect(outdatedTimeResponse.status).toBe(409);
    expect(enabled.addOns[0]).toMatchObject({ name: 'AutoSnapshot', snapshotTimeOfDay: '04:00' });
    expect(Array.isArray(autoSnapshots)).toBe(true);
    expect(disabled.addOns).toEqual([expect.objectContaining({ status: 'Disabled' })]);
  });

  it('should attach, detach and release a static IP, refusing to release it while attached', async () => {
    // Arrange
    const instanceName = uniqueName(NAME_PREFIX);
    const staticIpName = uniqueName(`${NAME_PREFIX}-ip`);
    await createInstance({
      instanceNames: [instanceName],
      availabilityZone: 'us-east-1a',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
    });
    await waitForState(instanceName, 'running');

    // Act
    const allocate = await send('/static-ips', 'POST', { staticIpName });
    const { staticIp } = (await allocate.json()) as { staticIp: StaticIpSummary };
    created.staticIps.push(staticIpName);
    const attach = await send(`/static-ips/${staticIpName}/attach`, 'POST', { instanceName });
    const attachedInstance = await getInstance(instanceName);
    const releaseAttached = await send(`/static-ips/${staticIpName}`, 'DELETE');
    const detach = await send(`/static-ips/${staticIpName}/detach`, 'POST');
    const { staticIps } = await readJson<{ staticIps: StaticIpSummary[] }>('/static-ips');
    const release = await send(`/static-ips/${staticIpName}`, 'DELETE');

    // Assert
    expect(allocate.status).toBe(201);
    expect(staticIp).toMatchObject({ name: staticIpName, isAttached: false });
    expect(attach.status).toBe(204);
    expect(attachedInstance).toMatchObject({
      isStaticIp: true,
      publicIpAddress: staticIp.ipAddress,
    });
    expect(releaseAttached.status).toBe(409);
    expect(detach.status).toBe(204);
    expect(staticIps.find((candidate) => candidate.name === staticIpName)?.isAttached).toBe(false);
    expect(release.status).toBe(204);
  });

  it('should snapshot an instance and create a larger instance from the snapshot', async () => {
    // Arrange
    const sourceName = uniqueName(NAME_PREFIX);
    const snapshotName = uniqueName(`${NAME_PREFIX}-snap`);
    const copyName = uniqueName(NAME_PREFIX);
    await createInstance({
      instanceNames: [sourceName],
      availabilityZone: 'us-east-1a',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'micro_3_0',
    });
    await waitForState(sourceName, 'running');

    // Act
    const snapshotResponse = await send(`/instances/${sourceName}/snapshots`, 'POST', {
      snapshotName,
      tags: [{ key: 'env', value: 'dev' }],
    });
    created.snapshots.push(snapshotName);
    const { instanceSnapshot } = (await snapshotResponse.json()) as {
      instanceSnapshot: InstanceSnapshotSummary;
    };
    // The emulator refuses to restore from a snapshot that is still pending
    const available = await waitFor(() => getSnapshot(snapshotName), 'available');
    const tooSmall = await send('/instances', 'POST', {
      instanceNames: [copyName],
      availabilityZone: 'us-east-1c',
      bundleId: 'nano_3_0',
      instanceSnapshotName: snapshotName,
    });
    await createInstance({
      instanceNames: [copyName],
      availabilityZone: 'us-east-1c',
      bundleId: 'small_3_0',
      instanceSnapshotName: snapshotName,
    });
    const copy = await waitForState(copyName, 'running');
    const { instanceSnapshots } = await readJson<{ instanceSnapshots: InstanceSnapshotSummary[] }>(
      '/instance-snapshots',
    );
    const deleteResponse = await send(`/instance-snapshots/${snapshotName}`, 'DELETE');
    const afterDelete = await send(`/instance-snapshots/${snapshotName}`);

    // Assert
    expect(snapshotResponse.status).toBe(201);
    expect(instanceSnapshot).toMatchObject({
      name: snapshotName,
      fromInstanceName: sourceName,
      fromBlueprintId: 'ubuntu_24_04',
      tags: [{ key: 'env', value: 'dev' }],
    });
    expect(available.state).toBe('available');
    expect(tooSmall.status).toBe(400);
    expect(copy).toMatchObject({
      blueprintId: 'ubuntu_24_04',
      bundleId: 'small_3_0',
      location: { availabilityZone: 'us-east-1c' },
    });
    expect(instanceSnapshots.map((snapshot) => snapshot.name)).toContain(snapshotName);
    expect(deleteResponse.status).toBe(204);
    expect(afterDelete.status).toBe(404);
  });

  it('should create, import, download the default key pair and delete them', async () => {
    // Arrange
    const createdName = uniqueName(`${NAME_PREFIX}-key`);
    const importedName = uniqueName(`${NAME_PREFIX}-key`);

    // Act
    const createResponse = await send('/key-pairs', 'POST', { keyPairName: createdName });
    created.keyPairs.push(createdName);
    const createdKey = (await createResponse.json()) as {
      keyPair: KeyPairSummary;
      privateKey: string;
    };
    const duplicate = await send('/key-pairs', 'POST', { keyPairName: createdName });
    const importResponse = await send('/key-pairs/import', 'POST', {
      keyPairName: importedName,
      publicKey: openSshRsaLine(),
    });
    created.keyPairs.push(importedName);
    const defaultResponse = await send('/key-pairs/default', 'POST');
    created.usedDefaultKeyPair = true;
    const defaultKey = (await defaultResponse.json()) as {
      keyPair: KeyPairSummary;
      privateKey: string;
    };
    const { keyPairs } = await readJson<{ keyPairs: KeyPairSummary[] }>('/key-pairs');
    const deleteDefault = await send('/key-pairs/LightsailDefaultKeyPair', 'DELETE');
    const deleteCreated = await send(`/key-pairs/${createdName}`, 'DELETE');
    const deleteImported = await send(`/key-pairs/${importedName}`, 'DELETE');

    // Assert
    expect(createResponse.status).toBe(201);
    expect(createdKey.keyPair).toMatchObject({ name: createdName, isDefault: false });
    expect(createdKey.privateKey).toMatch(/^-----BEGIN RSA PRIVATE KEY-----/);
    expect(duplicate.status).toBe(409);
    expect(importResponse.status).toBe(201);
    expect(defaultResponse.status).toBe(200);
    expect(defaultKey.keyPair).toMatchObject({ name: 'LightsailDefaultKeyPair', isDefault: true });
    expect(defaultKey.privateKey).toMatch(/^-----BEGIN RSA PRIVATE KEY-----/);
    expect(keyPairs.map((keyPair) => keyPair.name)).toEqual(
      expect.arrayContaining(['LightsailDefaultKeyPair', createdName, importedName]),
    );
    expect([deleteDefault.status, deleteCreated.status, deleteImported.status]).toEqual([
      204, 204, 204,
    ]);
  });
});
