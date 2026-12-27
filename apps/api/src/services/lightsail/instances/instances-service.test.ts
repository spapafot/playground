import {
  CreateInstancesCommand,
  CreateInstancesFromSnapshotCommand,
  GetBlueprintsCommand,
  GetBundlesCommand,
  GetInstanceCommand,
  GetInstanceSnapshotCommand,
  GetOperationsForResourceCommand,
  type Instance,
  LightsailClient,
  SetIpAddressTypeCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BlueprintSummary, InstanceBundle } from '../catalog/catalog-service.js';
import { planProblem, snapshotSizeProblem } from './instance-plan.js';
import {
  createInstances,
  type CreateInstancesInput,
  listOperations,
  setInstanceIpAddressType,
  toInstanceAccessInfo,
  toInstanceDetail,
  toSdkPortInfo,
} from './instances-service.js';
import { createTestLightsailContext } from '../lightsail-test-context.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

const runningInstance: Instance = {
  name: 'lc-ls-inst-web',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:Instance/abc',
  supportCode: '000000000000/abc',
  createdAt: new Date('2026-11-21T13:11:59.363Z'),
  location: { availabilityZone: 'us-east-1a', regionName: 'us-east-1' },
  blueprintId: 'ubuntu_24_04',
  blueprintName: 'Ubuntu 24 04',
  bundleId: 'nano_3_0',
  addOns: [
    {
      name: 'AutoSnapshot',
      status: 'Enabled',
      snapshotTimeOfDay: '06:00',
      nextSnapshotTimeOfDay: '06:00',
    },
  ],
  publicIpAddress: '198.18.0.19',
  privateIpAddress: '172.26.0.19',
  ipv6Addresses: ['2001:DB8:0:0:0:0:0:13'],
  ipAddressType: 'dualstack',
  hardware: {
    cpuCount: 2,
    ramSizeInGb: 0.5,
    disks: [
      { name: 'lc-ls-inst-data', path: '/dev/xvdf', sizeInGb: 8, isSystemDisk: false },
      { path: '/dev/xvda', sizeInGb: 20, isSystemDisk: true, state: 'in-use' },
    ],
  },
  networking: {
    monthlyTransfer: { gbPerMonthAllocated: 1024 },
    ports: [
      { fromPort: 22, toPort: 22, protocol: 'tcp', cidrs: ['0.0.0.0/0'], ipv6Cidrs: ['::/0'] },
    ],
  },
  state: { code: 16, name: 'running' },
  username: 'ubuntu',
  sshKeyName: 'LightsailDefaultKeyPair',
  tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
};

function blueprint(overrides: Partial<BlueprintSummary> = {}): BlueprintSummary {
  return {
    blueprintId: 'ubuntu_24_04',
    name: 'Ubuntu 24 04',
    group: 'ubuntu',
    type: 'os',
    description: null,
    version: '24.04',
    platform: 'LINUX_UNIX',
    minPower: 0,
    supportsIpv6Only: true,
    isActive: true,
    productUrl: null,
    licenseUrl: null,
    ...overrides,
  };
}

function bundle(overrides: Partial<InstanceBundle> = {}): InstanceBundle {
  return {
    bundleId: 'nano_3_0',
    name: 'Nano',
    price: 5,
    cpuCount: 2,
    ramSizeInGb: 0.5,
    diskSizeInGb: 20,
    transferPerMonthInGb: 1024,
    power: 298,
    supportedPlatforms: ['LINUX_UNIX'],
    isActive: true,
    publicIpv4AddressCount: 1,
    ...overrides,
  };
}

function createInput(overrides: Partial<CreateInstancesInput> = {}): CreateInstancesInput {
  return {
    instanceNames: ['lc-ls-inst-web-1', 'lc-ls-inst-web-2'],
    availabilityZone: 'us-east-1b',
    bundleId: 'nano_3_0',
    blueprintId: 'ubuntu_24_04',
    tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
    automaticSnapshots: false,
    ...overrides,
  };
}

function mockCatalogs(): void {
  lightsailMock.on(GetBlueprintsCommand).resolves({
    blueprints: [
      { blueprintId: 'ubuntu_24_04', platform: 'LINUX_UNIX', minPower: 0, isActive: true },
      { blueprintId: 'windows_server_2022', platform: 'WINDOWS', minPower: 500, isActive: true },
    ],
  });
  lightsailMock.on(GetBundlesCommand).resolves({
    bundles: [
      { bundleId: 'nano_3_0', power: 298, diskSizeInGb: 20, supportedPlatforms: ['LINUX_UNIX'] },
      { bundleId: 'micro_3_0', power: 500, diskSizeInGb: 40, supportedPlatforms: ['LINUX_UNIX'] },
      { bundleId: 'nano_win_3_0', power: 298, supportedPlatforms: ['WINDOWS'] },
      {
        bundleId: 'nano_ipv6_3_0',
        power: 298,
        diskSizeInGb: 20,
        supportedPlatforms: ['LINUX_UNIX'],
        publicIpv4AddressCount: 0,
      },
    ],
  });
  lightsailMock.on(GetInstanceCommand).callsFake(({ instanceName }: { instanceName: string }) => ({
    instance: { ...runningInstance, name: instanceName, state: { name: 'pending' } },
  }));
}

beforeEach(() => {
  lightsailMock.reset();
});

describe('toInstanceDetail', () => {
  it('should map the firewall rules, add-ons, transfer and disks with the system disk first', () => {
    // Act
    const detail = toInstanceDetail(runningInstance, 'us-east-1');

    // Assert
    expect(detail).toMatchObject({
      name: 'lc-ls-inst-web',
      state: 'running',
      diskSizeInGb: 20,
      ipAddressType: 'dualstack',
      monthlyTransferInGb: 1024,
      addOns: [{ name: 'AutoSnapshot', status: 'Enabled', snapshotTimeOfDay: '06:00' }],
      ports: [
        {
          protocol: 'tcp',
          fromPort: 22,
          toPort: 22,
          cidrs: ['0.0.0.0/0'],
          ipv6Cidrs: ['::/0'],
          cidrListAliases: [],
        },
      ],
      tags: [
        { key: 'env', value: 'dev' },
        { key: 'solo', value: null },
      ],
    });
    expect(detail.disks.map((disk) => disk.path)).toEqual(['/dev/xvda', '/dev/xvdf']);
  });
});

describe('toInstanceAccessInfo', () => {
  it('should keep the connection details and leave out the temporary keys', () => {
    // Act
    const access = toInstanceAccessInfo({
      instanceName: 'lc-ls-inst-web',
      protocol: 'ssh',
      ipAddress: '198.18.0.19',
      ipv6Addresses: ['2001:DB8:0:0:0:0:0:13'],
      username: 'ubuntu',
      privateKey: '-----BEGIN RSA PRIVATE KEY-----',
      certKey: 'ssh-rsa-cert-v01@openssh.com AAAA',
      password: 'secret',
      hostKeys: [
        {
          algorithm: 'ssh-ed25519',
          publicKey: 'AAAAC3',
          fingerprintSHA1: 'SHA1:abc',
          fingerprintSHA256: 'SHA256:def',
        },
      ],
    });

    // Assert
    expect(access).toEqual({
      instanceName: 'lc-ls-inst-web',
      protocol: 'ssh',
      ipAddress: '198.18.0.19',
      ipv6Addresses: ['2001:DB8:0:0:0:0:0:13'],
      username: 'ubuntu',
      hostKeys: [
        { algorithm: 'ssh-ed25519', fingerprintSha1: 'SHA1:abc', fingerprintSha256: 'SHA256:def' },
      ],
    });
    expect(JSON.stringify(access)).not.toContain('PRIVATE KEY');
  });
});

describe('toSdkPortInfo', () => {
  it('should leave out an empty alias list and keep the console alias', () => {
    // Arrange
    const rule = { protocol: 'tcp', fromPort: 443, toPort: 443, cidrs: [], ipv6Cidrs: [] };

    // Act
    const withoutAlias = toSdkPortInfo({ ...rule, cidrListAliases: [] });
    const withAlias = toSdkPortInfo({ ...rule, cidrListAliases: ['lightsail-connect'] });

    // Assert
    expect(withoutAlias.cidrListAliases).toBeUndefined();
    expect(withAlias.cidrListAliases).toEqual(['lightsail-connect']);
  });
});

describe('planProblem', () => {
  it('should accept a Linux bundle for a Linux blueprint', () => {
    expect(planProblem(blueprint(), bundle())).toBeNull();
  });

  it('should refuse a Linux bundle for a Windows blueprint', () => {
    // Act
    const problem = planProblem(
      blueprint({ blueprintId: 'windows_server_2022', platform: 'WINDOWS', minPower: 500 }),
      bundle(),
    );

    // Assert
    expect(problem).toBe(
      'The bundle nano_3_0 does not support the WINDOWS platform of windows_server_2022.',
    );
  });

  it('should refuse an IPv6-only bundle for a blueprint that needs IPv4', () => {
    const ipv6Only = bundle({ bundleId: 'nano_ipv6_3_0', publicIpv4AddressCount: 0 });
    expect(planProblem(blueprint(), ipv6Only)).toBeNull();
    expect(planProblem(blueprint({ name: 'WordPress', supportsIpv6Only: false }), ipv6Only)).toBe(
      "WordPress isn't compatible with an IPv6-only instance plan.",
    );
  });

  it('should refuse a bundle below the blueprint minimum power', () => {
    // Act
    const problem = planProblem(
      blueprint({ blueprintId: 'windows_server_2022', platform: 'WINDOWS', minPower: 500 }),
      bundle({ bundleId: 'nano_win_3_0', supportedPlatforms: ['WINDOWS'], power: 298 }),
    );

    // Assert
    expect(problem).toBe(
      'The bundle nano_win_3_0 is too small for windows_server_2022; choose a larger size.',
    );
  });
});

describe('snapshotSizeProblem', () => {
  it('should refuse a bundle whose disk is smaller than the snapshot', () => {
    expect(snapshotSizeProblem('lc-snap', 40, bundle({ diskSizeInGb: 20 }))).toBe(
      'The bundle nano_3_0 has a 20 GB disk, smaller than the 40 GB of lc-snap.',
    );
    expect(snapshotSizeProblem('lc-snap', 20, bundle({ diskSizeInGb: 20 }))).toBeNull();
  });
});

describe('createInstances', () => {
  it('should create the instances with tags and the automatic snapshot add-on', async () => {
    // Arrange
    mockCatalogs();
    lightsailMock.on(CreateInstancesCommand).resolves({});

    // Act
    const instances = await createInstances(
      context,
      createInput({ automaticSnapshots: true, snapshotTimeOfDay: '23:00', userData: 'echo hi' }),
    );

    // Assert
    expect(lightsailMock.commandCalls(CreateInstancesCommand)[0]?.args[0].input).toEqual({
      instanceNames: ['lc-ls-inst-web-1', 'lc-ls-inst-web-2'],
      availabilityZone: 'us-east-1b',
      blueprintId: 'ubuntu_24_04',
      bundleId: 'nano_3_0',
      keyPairName: undefined,
      userData: 'echo hi',
      tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
      addOns: [
        { addOnType: 'AutoSnapshot', autoSnapshotAddOnRequest: { snapshotTimeOfDay: '23:00' } },
      ],
    });
    expect(instances.map((instance) => [instance.name, instance.state])).toEqual([
      ['lc-ls-inst-web-1', 'pending'],
      ['lc-ls-inst-web-2', 'pending'],
    ]);
  });

  it('should ask for IPv6 only when the plan has no public IPv4 address', async () => {
    // Arrange
    mockCatalogs();
    lightsailMock.on(CreateInstancesCommand).resolves({});
    lightsailMock.on(GetInstanceCommand).resolves({ instance: runningInstance });

    // Act
    await createInstances(context, createInput({ bundleId: 'nano_ipv6_3_0' }));

    // Assert
    expect(lightsailMock.commandCalls(CreateInstancesCommand)[0]?.args[0].input).toMatchObject({
      bundleId: 'nano_ipv6_3_0',
      ipAddressType: 'ipv6',
    });
  });

  it('should create from a snapshot and check the bundle against the snapshot', async () => {
    // Arrange
    mockCatalogs();
    lightsailMock.on(GetInstanceSnapshotCommand).resolves({
      instanceSnapshot: { name: 'lc-snap', fromBlueprintId: 'ubuntu_24_04', sizeInGb: 40 },
    });
    lightsailMock.on(CreateInstancesFromSnapshotCommand).resolves({});
    const input = createInput({
      blueprintId: undefined,
      instanceSnapshotName: 'lc-snap',
      instanceNames: ['lc-ls-inst-copy'],
    });

    // Act
    const tooSmall = createInstances(context, input);
    await expect(tooSmall).rejects.toMatchObject({ name: 'InvalidInputException' });
    await createInstances(context, { ...input, bundleId: 'micro_3_0' });

    // Assert
    const calls = lightsailMock.commandCalls(CreateInstancesFromSnapshotCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input).toMatchObject({
      instanceNames: ['lc-ls-inst-copy'],
      instanceSnapshotName: 'lc-snap',
      bundleId: 'micro_3_0',
    });
    expect(lightsailMock.commandCalls(CreateInstancesCommand)).toHaveLength(0);
  });

  it('should refuse a Windows blueprint on a Linux bundle before calling the emulator', async () => {
    // Arrange
    mockCatalogs();

    // Act
    const result = createInstances(context, createInput({ blueprintId: 'windows_server_2022' }));

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'InvalidInputException',
      $metadata: { httpStatusCode: 400 },
    });
    expect(lightsailMock.commandCalls(CreateInstancesCommand)).toHaveLength(0);
  });
});

describe('setInstanceIpAddressType', () => {
  const sentTypes = () =>
    lightsailMock.commandCalls(SetIpAddressTypeCommand).map((call) => call.args[0].input);

  beforeEach(() => {
    mockCatalogs();
    lightsailMock.on(SetIpAddressTypeCommand).resolves({});
  });

  it.each([
    ['dualstack', 'ipv4', undefined],
    ['ipv4', 'dualstack', undefined],
    ['dualstack', 'ipv6', true],
    ['ipv6', 'dualstack', true],
  ] as const)(
    'should change %s to %s and accept a new plan only when needed',
    async (from, to, accepts) => {
      // Arrange
      lightsailMock
        .on(GetInstanceCommand)
        .resolves({ instance: { ...runningInstance, ipAddressType: from } });

      // Act
      await setInstanceIpAddressType(context, 'web', { ipAddressType: to, loaded: from });

      // Assert
      expect(sentTypes()).toEqual([
        {
          resourceType: 'Instance',
          resourceName: 'web',
          ipAddressType: to,
          acceptBundleUpdate: accepts,
        },
      ]);
    },
  );

  it('should refuse a type that was changed elsewhere, and IPv6-only for an app that needs IPv4', async () => {
    // Arrange
    lightsailMock.on(GetBlueprintsCommand).resolves({
      blueprints: [
        { blueprintId: 'wordpress', name: 'WordPress', group: 'wordpress', type: 'app' },
      ],
    });
    lightsailMock
      .on(GetInstanceCommand)
      .resolves({ instance: { ...runningInstance, blueprintId: 'wordpress' } });

    // Act
    const outdated = setInstanceIpAddressType(context, 'web', {
      ipAddressType: 'dualstack',
      loaded: 'ipv4',
    });
    const incompatible = setInstanceIpAddressType(context, 'web', { ipAddressType: 'ipv6' });

    // Assert
    await expect(outdated).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    await expect(incompatible).rejects.toThrow("WordPress isn't compatible");
    expect(sentTypes()).toEqual([]);
  });
});

describe('listOperations', () => {
  it('should list the operations newest first', async () => {
    // Arrange
    lightsailMock.on(GetOperationsForResourceCommand).resolves({
      operations: [
        { id: '1', operationType: 'CreateInstance', createdAt: new Date('2026-11-21T13:00:00Z') },
        { id: '2', operationType: 'StopInstance', createdAt: new Date('2026-11-21T14:00:00Z') },
      ],
    });

    // Act
    const operations = await listOperations(context, 'lc-ls-inst-web');

    // Assert
    expect(operations.map((operation) => operation.operationType)).toEqual([
      'StopInstance',
      'CreateInstance',
    ]);
  });
});
