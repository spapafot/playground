import type { ImageSummary } from '../images/images-types';
import type { DataProtectionSettings } from '../settings/settings-types';
import type { SnapshotSummary } from '../snapshots/snapshots-types';
import type { InstanceOption, VolumeAttachmentSummary, VolumeSummary } from './volumes-types';

export const VOLUME_ID = 'vol-0000000000000000a';
export const ROOT_VOLUME_ID = 'vol-0000000000000000b';
export const INSTANCE_ID = 'i-00000000000000001';
export const SNAPSHOT_ID = 'snap-0000000000000000a';
export const CREATED = '2026-11-15T10:00:00.000Z';

export function attachment(
  overrides: Partial<VolumeAttachmentSummary> = {},
): VolumeAttachmentSummary {
  return {
    instanceId: INSTANCE_ID,
    instanceName: 'web',
    instanceState: 'running',
    device: '/dev/sdf',
    state: 'attached',
    attachTime: CREATED,
    deleteOnTermination: false,
    isRootDevice: false,
    ...overrides,
  };
}

export function volume(overrides: Partial<VolumeSummary> = {}): VolumeSummary {
  return {
    volumeId: VOLUME_ID,
    name: 'data',
    volumeType: 'gp3',
    sizeGiB: 20,
    iops: 3000,
    throughput: 125,
    ownerId: '000000000000',
    snapshotId: null,
    sourceVolumeId: null,
    createTime: CREATED,
    availabilityZone: 'us-east-1a',
    availabilityZoneId: 'use1-az1',
    state: 'available',
    encrypted: false,
    kmsKeyId: null,
    fastRestored: false,
    multiAttachEnabled: false,
    managed: false,
    operatorPrincipal: null,
    volumeArn: null,
    attachments: [],
    status: { status: 'ok', ioEnabled: 'passed', ioPerformance: 'not-applicable' },
    tags: [{ key: 'Name', value: 'data' }],
    ...overrides,
  };
}

export function rootVolume(instanceState: string): VolumeSummary {
  return volume({
    volumeId: ROOT_VOLUME_ID,
    name: null,
    sizeGiB: 8,
    state: 'in-use',
    tags: [],
    attachments: [
      attachment({
        device: '/dev/xvda',
        isRootDevice: true,
        deleteOnTermination: true,
        instanceState,
      }),
    ],
  });
}

export function instanceOption(overrides: Partial<InstanceOption> = {}): InstanceOption {
  return {
    instanceId: INSTANCE_ID,
    name: 'web',
    state: 'running',
    instanceType: 't3.micro',
    availabilityZone: 'us-east-1a',
    rootDeviceName: '/dev/xvda',
    deviceNames: ['/dev/xvda'],
    ...overrides,
  };
}

export function snapshot(overrides: Partial<SnapshotSummary> = {}): SnapshotSummary {
  return {
    snapshotId: SNAPSHOT_ID,
    name: 'backup',
    description: 'nightly',
    volumeId: VOLUME_ID,
    volumeSizeGiB: 20,
    fullSnapshotSizeBytes: 21474836480,
    storageTier: 'standard',
    state: 'completed',
    stateMessage: null,
    progress: '100%',
    startTime: new Date().toISOString(),
    completionTime: new Date().toISOString(),
    encrypted: false,
    kmsKeyId: null,
    ownerId: '000000000000',
    ownerAlias: null,
    availabilityZone: null,
    outpostArn: null,
    tiering: null,
    tags: [{ key: 'Name', value: 'backup' }],
    ...overrides,
  };
}

export function image(overrides: Partial<ImageSummary> = {}): ImageSummary {
  return {
    imageId: 'ami-0000000000000004c',
    name: 'al2023-ami-2023.8.20251104.0-kernel-6.18-x86_64',
    nameTag: null,
    description: 'Amazon Linux 2023 AMI 2023.8.20251104.0 x86_64 HVM kernel-6.18',
    ownerId: '<owner id>',
    ownerAlias: 'amazon',
    imageLocation: 'amazon/al2023-ami-2023.8.20251104.0-kernel-6.18-x86_64',
    public: true,
    state: 'available',
    creationDate: '2025-11-04T05:52:41.000Z',
    deprecationTime: null,
    platform: null,
    platformDetails: 'Linux/UNIX',
    usageOperation: 'RunInstances',
    architecture: 'x86_64',
    rootDeviceName: '/dev/xvda',
    rootDeviceType: 'ebs',
    virtualizationType: 'hvm',
    hypervisor: 'xen',
    bootMode: 'uefi-preferred',
    enaSupport: true,
    imageType: 'machine',
    freeTierEligible: true,
    deregistrationProtection: 'disabled',
    imdsSupport: null,
    publicSsmParameterName: null,
    blockDevices: [
      {
        deviceName: '/dev/xvda',
        snapshotId: 'snap-0000000000000004d',
        volumeSizeGiB: 8,
        volumeType: 'gp3',
        deleteOnTermination: true,
        encrypted: false,
        virtualName: null,
      },
    ],
    tags: [],
    ...overrides,
  };
}

/** The Arm twin of image(). */
export function armImage(overrides: Partial<ImageSummary> = {}): ImageSummary {
  return image({
    imageId: 'ami-0000000000000004e',
    name: 'al2023-ami-2023.8.20251104.0-kernel-6.18-arm64',
    description: 'Amazon Linux 2023 AMI 2023.8.20251104.0 arm64 HVM kernel-6.18',
    architecture: 'arm64',
    bootMode: 'uefi',
    ...overrides,
  });
}

export function windowsImage(): ImageSummary {
  return image({
    imageId: 'ami-0000000000000006c',
    name: 'Windows_Server-2022-English-Full-Base-2024.11.13',
    description: 'Microsoft Windows Server 2022 Full Locale English AMI provided by Amazon',
    // The emulator capitalises Platform
    platform: 'Windows',
    platformDetails: 'Windows',
    rootDeviceName: '/dev/sda1',
    freeTierEligible: false,
  });
}

export function dataProtection(
  overrides: Partial<DataProtectionSettings> = {},
): DataProtectionSettings {
  return {
    ebsEncryptionByDefault: false,
    imageBlockPublicAccessState: 'unblocked',
    snapshotBlockPublicAccessState: 'unblocked',
    instanceMetadataDefaults: {
      httpEndpoint: null,
      httpTokens: null,
      httpTokensEnforced: null,
      httpPutResponseHopLimit: null,
      instanceMetadataTags: null,
    },
    ...overrides,
  };
}
