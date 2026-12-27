// Shared fixtures for Lightsail page tests, shaped like the emulator's answers (probe of
// 2026-11-21). Areas add their own in <area>/<area>-test-data.ts.
import type {
  BlueprintSummary,
  DiskSummary,
  InstanceBundle,
  InstanceSummary,
  RegionInfo,
} from './lightsail-types';

export const testRegion: RegionInfo = {
  name: 'us-east-1',
  displayName: 'Virginia',
  description: 'This region is recommended to serve users in the eastern United States',
  availabilityZones: [
    'us-east-1a',
    'us-east-1b',
    'us-east-1c',
    'us-east-1d',
    'us-east-1e',
    'us-east-1f',
  ],
};

function blueprint(
  overrides: Partial<BlueprintSummary> & { blueprintId: string },
): BlueprintSummary {
  return {
    name: overrides.blueprintId,
    group: overrides.blueprintId,
    type: 'os',
    description: null,
    version: '1',
    platform: 'LINUX_UNIX',
    minPower: 0,
    supportsIpv6Only: overrides.type !== 'app',
    isActive: true,
    productUrl: null,
    licenseUrl: null,
    ...overrides,
  };
}

export const testBlueprints: BlueprintSummary[] = [
  blueprint({ blueprintId: 'wordpress', name: 'Wordpress', type: 'app', version: '2026.09.17' }),
  blueprint({ blueprintId: 'nodejs', name: 'Nodejs', type: 'app', version: '2026.09.17' }),
  blueprint({ blueprintId: 'ubuntu_24_04', name: 'Ubuntu 24 04', version: '24.04' }),
  blueprint({ blueprintId: 'amazon_linux_2023', name: 'Amazon Linux 2023', version: '2023' }),
  blueprint({
    blueprintId: 'windows_server_2022',
    name: 'Windows Server 2022',
    platform: 'WINDOWS',
    minPower: 500,
  }),
];

function bundle(overrides: Partial<InstanceBundle> & { bundleId: string }): InstanceBundle {
  return {
    name: overrides.bundleId,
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

export const testBundles: InstanceBundle[] = [
  bundle({ bundleId: 'nano_3_0', name: 'Nano' }),
  bundle({
    bundleId: 'micro_3_0',
    name: 'Micro',
    price: 7,
    ramSizeInGb: 1,
    diskSizeInGb: 40,
    transferPerMonthInGb: 2048,
    power: 500,
  }),
  bundle({
    bundleId: 'nano_win_3_0',
    name: 'Nano',
    price: 9.5,
    diskSizeInGb: 30,
    power: 298,
    supportedPlatforms: ['WINDOWS'],
  }),
  bundle({
    bundleId: 'micro_win_3_0',
    name: 'Micro',
    price: 14,
    ramSizeInGb: 1,
    diskSizeInGb: 40,
    transferPerMonthInGb: 2048,
    power: 500,
    supportedPlatforms: ['WINDOWS'],
  }),
  bundle({ bundleId: 'nano_ipv6_3_0', name: 'Nano', price: 3.5, publicIpv4AddressCount: 0 }),
  bundle({
    bundleId: 'micro_ipv6_3_0',
    name: 'Micro',
    price: 5,
    ramSizeInGb: 1,
    diskSizeInGb: 40,
    power: 500,
    publicIpv4AddressCount: 0,
  }),
  bundle({
    bundleId: 'm_large_1_0',
    name: 'Large',
    price: 74,
    ramSizeInGb: 16,
    diskSizeInGb: 160,
    power: 3000,
  }),
];

export function testInstance(overrides: Partial<InstanceSummary> = {}): InstanceSummary {
  return {
    name: 'lc-ls-web-1',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Instance/11111111-2222-3333-4444-555555555555',
    createdAt: '2026-11-21T12:49:21.150Z',
    location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
    blueprintId: 'ubuntu_24_04',
    blueprintName: 'Ubuntu 24 04',
    bundleId: 'micro_3_0',
    state: 'running',
    ipAddressType: 'dualstack',
    publicIpAddress: '198.18.0.3',
    privateIpAddress: '172.26.0.3',
    ipv6Addresses: ['2001:DB8:0:0:0:0:0:3'],
    isStaticIp: false,
    cpuCount: 2,
    ramSizeInGb: 1,
    diskSizeInGb: 40,
    username: 'ubuntu',
    sshKeyName: null,
    tags: [],
    ...overrides,
  };
}

export function testDisk(overrides: Partial<DiskSummary> = {}): DiskSummary {
  return {
    name: 'lc-ls-disk-1',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:Disk/11111111-2222-3333-4444-666666666666',
    createdAt: '2026-11-21T12:50:06.568Z',
    location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
    sizeInGb: 8,
    iops: 100,
    state: 'available',
    isAttached: false,
    attachedTo: null,
    path: null,
    addOns: [],
    tags: [],
    ...overrides,
  };
}

/** The mockApi routes every create form needs for its location and plans. */
export const catalogRoutes = {
  '/api/lightsail/catalog/region': { body: { region: testRegion } },
  '/api/lightsail/catalog/blueprints': { body: { blueprints: testBlueprints } },
  '/api/lightsail/catalog/bundles': { body: { bundles: testBundles } },
};
