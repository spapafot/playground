import { capacityApiPaths } from './capacity-api';
import type { CapacityProvider, VolumeSettings } from './capacity-types';

const API_BASE = '/api';

export const PROVIDER_ID = 'lc_gpu-abcdefghij';
export const PROVIDER_ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:capacity-provider/${PROVIDER_ID}`;
export const OPERATOR_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-operator';

export const CAPACITY_API = {
  providers: API_BASE + capacityApiPaths.providers,
  provider: API_BASE + capacityApiPaths.provider(PROVIDER_ID),
  agentVersions: API_BASE + capacityApiPaths.agentVersions(PROVIDER_ID),
  instanceTypes: `${API_BASE}/ec2/instance-types`,
  keyPairs: `${API_BASE}/ec2/key-pairs`,
  instanceProfiles: `${API_BASE}/ec2/instances/instance-profiles`,
  capacityReservations: `${API_BASE}/ec2/capacity-reservations`,
};

export const KMS_KEY_ARN =
  'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';
export const INSTANCE_PROFILE_ARN = 'arn:aws:iam::000000000000:instance-profile/lc-profile';
export const RESERVATION_ID = 'cr-0123456789abcdef0';
export const SNAPSHOT_ID = 'snap-0123456789abcdef0';

export const INSTANCE_TYPES = {
  instanceTypes: [
    {
      instanceType: 'm5.large',
      architecture: 'x86_64',
      vcpus: 2,
      memoryGiB: 8,
      networkPerformance: 'Up to 10 Gigabit',
    },
    {
      instanceType: 'm7g.large',
      architecture: 'arm64',
      vcpus: 2,
      memoryGiB: 8,
      networkPerformance: 'Up to 12.5 Gigabit',
    },
  ],
};

const DEFAULT_VOLUME_SETTINGS: VolumeSettings = {
  volumeType: 'gp3',
  iops: null,
  throughput: null,
  encrypted: null,
  kmsKeyArn: null,
};

export function createProvider(overrides: Partial<CapacityProvider> = {}): CapacityProvider {
  return {
    id: PROVIDER_ID,
    arn: PROVIDER_ARN,
    name: 'lc_gpu',
    status: 'READY',
    updatedAt: '2026-12-21T10:00:00.000Z',
    description: 'For the shop',
    statusReason: null,
    createdAt: '2026-12-20T10:00:00.000Z',
    operatorRoleArn: OPERATOR_ROLE_ARN,
    operatingSystem: 'LINUX_X86_64',
    instanceTypes: ['m5.*'],
    subnetIds: ['subnet-0a'],
    securityGroupIds: ['sg-0a'],
    monitoring: null,
    keyPairName: null,
    instanceProfileArn: null,
    capacityReservation: null,
    rootVolume: { ...DEFAULT_VOLUME_SETTINGS, freeSpaceGiB: 30 },
    volumes: [{ ...DEFAULT_VOLUME_SETTINGS, name: 'data', sizeGiB: 20, snapshotId: null }],
    idleInstanceTimeoutSeconds: 600,
    maxLifetimeSeconds: null,
    otherLaunchSettings: {},
    ...overrides,
  };
}

/** Everything that the form has a field for, and one setting that has none. */
export const ADDITIONAL_SETTINGS: Partial<CapacityProvider> = {
  monitoring: 'DETAILED',
  keyPairName: 'lc-key',
  instanceProfileArn: INSTANCE_PROFILE_ARN,
  capacityReservation: {
    preference: 'capacity-reservations-only',
    id: RESERVATION_ID,
    resourceGroupArn: null,
  },
  rootVolume: {
    volumeType: 'io2',
    iops: 9000,
    throughput: null,
    encrypted: false,
    kmsKeyArn: null,
    freeSpaceGiB: 30,
  },
  volumes: [
    {
      name: 'data',
      sizeGiB: 20,
      volumeType: 'gp3',
      iops: 5000,
      throughput: 300,
      encrypted: true,
      kmsKeyArn: KMS_KEY_ARN,
      snapshotId: SNAPSHOT_ID,
    },
  ],
  otherLaunchSettings: {
    propagatedTags: { team: 'support' },
    cpuOptions: { nestedVirtualization: 'ENABLED' },
  },
};
