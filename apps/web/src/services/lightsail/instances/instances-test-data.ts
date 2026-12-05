// Fixtures for the instances area's page tests, shaped like the emulator's answers (probe of
// 2026-11-21).
import { testInstance } from '../lightsail-test-data';
import type {
  FirewallRule,
  InstanceDetail,
  InstanceSnapshotSummary,
  KeyPairSummary,
  StaticIpSummary,
} from './instances-types';

export const INSTANCE_NAME = 'lc-ls-web-1';

/** The API path of an instance or one of its sub-resources. */
export function instanceApi(name: string = INSTANCE_NAME, suffix = ''): string {
  return `/api/lightsail/instances/${encodeURIComponent(name)}${suffix}`;
}

export const defaultFirewall: FirewallRule[] = [
  {
    protocol: 'tcp',
    fromPort: 22,
    toPort: 22,
    cidrs: ['0.0.0.0/0'],
    ipv6Cidrs: ['::/0'],
    cidrListAliases: [],
  },
  {
    protocol: 'tcp',
    fromPort: 80,
    toPort: 80,
    cidrs: ['0.0.0.0/0'],
    ipv6Cidrs: ['::/0'],
    cidrListAliases: [],
  },
];

export function testInstanceDetail(overrides: Partial<InstanceDetail> = {}): InstanceDetail {
  return {
    ...testInstance({ name: INSTANCE_NAME, sshKeyName: 'LightsailDefaultKeyPair' }),
    supportCode: '000000000000/11111111',
    ipAddressType: 'dualstack',
    ports: defaultFirewall,
    addOns: [],
    monthlyTransferInGb: 2048,
    disks: [
      {
        name: null,
        path: '/dev/xvda',
        sizeInGb: 40,
        iops: 120,
        isSystemDisk: true,
        state: 'in-use',
      },
    ],
    ...overrides,
  };
}

export function testKeyPair(overrides: Partial<KeyPairSummary> = {}): KeyPairSummary {
  return {
    name: 'lc-ls-key',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:KeyPair/1',
    createdAt: '2026-11-21T13:12:14.102Z',
    fingerprint: 'e8:b2:f2:df:4a:2c:e2:1d:b5:1b:ea:b5:4e:94:08:5c',
    isDefault: false,
    tags: [],
    ...overrides,
  };
}

export function testStaticIp(overrides: Partial<StaticIpSummary> = {}): StaticIpSummary {
  return {
    name: 'lc-ls-ip',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:StaticIp/1',
    createdAt: '2026-11-21T13:12:46.949Z',
    location: { regionName: 'us-east-1', availabilityZone: 'all' },
    ipAddress: '198.18.0.20',
    isAttached: false,
    attachedTo: null,
    ...overrides,
  };
}

export function testInstanceSnapshot(
  overrides: Partial<InstanceSnapshotSummary> = {},
): InstanceSnapshotSummary {
  return {
    name: 'lc-ls-snap',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:InstanceSnapshot/1',
    createdAt: '2026-11-21T13:12:46.989Z',
    location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
    state: 'available',
    progress: null,
    sizeInGb: 40,
    fromInstanceName: INSTANCE_NAME,
    fromBlueprintId: 'ubuntu_24_04',
    fromBundleId: 'micro_3_0',
    isFromAutoSnapshot: false,
    fromAttachedDisks: [],
    tags: [],
    ...overrides,
  };
}
