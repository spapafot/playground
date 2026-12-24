import type { ImageBlockDevice, ImageSummary } from '../images/images-types';
import type {
  DataVolumeInput,
  LaunchTemplateBlockDevice,
  RootVolumeInput,
  RootVolumeType,
} from '../launch-templates/launch-templates-types';
import { nextDeviceName } from '../volumes/volume-format';
import {
  VOLUME_TYPE_LIMITS,
  limitsOf,
  validateVolumeSettings,
  type VolumeSettingsDraft,
  type VolumeSettingsErrors,
} from '../volumes/volume-type-limits';
import type { VolumeTypeName } from '../volumes/volumes-types';

const DEFAULT_ROOT_DEVICE = '/dev/xvda';
/** The root devices of the emulator's AMIs, for a template whose AMI is not known. */
const COMMON_ROOT_DEVICES: readonly string[] = [DEFAULT_ROOT_DEVICE, '/dev/sda1'];
const DEFAULT_VOLUME_SIZE_GIB = 8;
/** st1 and sc1 cannot be boot volumes. */
export const ROOT_VOLUME_TYPES: readonly RootVolumeType[] = [
  'gp3',
  'gp2',
  'io1',
  'io2',
  'standard',
];
// /dev/sdf and /dev/xvdf on Linux, xvdf on Windows
const DEVICE_NAME_PATTERN = /^(\/dev\/[a-z][a-z0-9]*|xvd[a-z]{1,2})$/;

export interface RootVolumeDraft extends VolumeSettingsDraft {
  /** Root volume only: the user typed the size, so another AMI keeps it. */
  isSizeTyped?: boolean;
  /** The position in the source of the form; null for a volume added here. */
  sourceIndex: number | null;
  deviceName: string;
  encrypted: boolean;
  /** A key ARN or alias; empty is the default key. */
  kmsKeyId: string;
  deleteOnTermination: boolean;
}

/** A volume besides the root one: "Volume 2 (Custom)". */
export interface DataVolumeDraft extends RootVolumeDraft {
  /** Names the row while volumes are added and removed. */
  id: string;
  snapshotId: string | null;
}

export interface DataVolumeErrors extends VolumeSettingsErrors {
  deviceName?: string;
}

function isRootVolumeType(value: string | null | undefined): value is RootVolumeType {
  return ROOT_VOLUME_TYPES.includes(value as RootVolumeType);
}

/** EC2 creates a gp2 volume when a mapping names no type. */
function dataVolumeTypeOf(value: string | null): VolumeTypeName {
  return VOLUME_TYPE_LIMITS.find((limits) => limits.value === value)?.value ?? 'gp2';
}

function rootDeviceOf(image: ImageSummary | undefined): ImageBlockDevice | undefined {
  if (!image) return undefined;
  return (
    image.blockDevices.find((device) => device.deviceName === image.rootDeviceName) ??
    image.blockDevices[0]
  );
}

/**
 * The EBS volumes of the AMI besides its root volume. The emulator creates none of them at launch,
 * so they are no volumes of the instance; a volume of the form can use their device names.
 */
export function imageDataVolumes(image: ImageSummary | undefined): ImageBlockDevice[] {
  const root = rootDeviceOf(image);
  return (image?.blockDevices ?? []).filter(
    (device) => device !== root && !device.virtualName && device.volumeSizeGiB !== null,
  );
}

/** The size of the AMI's root snapshot, which the root volume cannot go below. */
export function minRootSizeOf(image: ImageSummary | undefined): number {
  return rootDeviceOf(image)?.volumeSizeGiB ?? 1;
}

/** An AMI whose root is an instance store has no EBS root volume to configure. */
export function hasEbsRoot(image: ImageSummary | undefined): boolean {
  return !image || image.rootDeviceType !== 'instance-store';
}

/** The type of the AMI's root volume, which a mapping without a type takes. */
function rootVolumeTypeOf(image: ImageSummary | undefined): RootVolumeType {
  const volumeType = rootDeviceOf(image)?.volumeType;
  return isRootVolumeType(volumeType) ? volumeType : 'gp3';
}

/** The AMI's root volume as the console proposes it: its size and type, 3000 IOPS on gp3. */
export function defaultRootVolume(image: ImageSummary | undefined): RootVolumeDraft {
  const device = rootDeviceOf(image);
  const volumeType = rootVolumeTypeOf(image);
  const limits = limitsOf(volumeType);
  return {
    sourceIndex: null,
    deviceName: image?.rootDeviceName ?? DEFAULT_ROOT_DEVICE,
    volumeType,
    size: String(device?.volumeSizeGiB ?? DEFAULT_VOLUME_SIZE_GIB),
    iops: String(limits.iops?.default ?? ''),
    throughput: String(limits.throughput?.default ?? ''),
    encrypted: device?.encrypted ?? false,
    kmsKeyId: '',
    deleteOnTermination: device?.deleteOnTermination ?? true,
  };
}

/**
 * Another AMI keeps the chosen volume but moves it to the AMI's root device and minimum size. A
 * size that is only the one of the previous AMI was not chosen, so it does not stay.
 */
export function fitRootVolume(
  rootVolume: RootVolumeDraft | null,
  image: ImageSummary | undefined,
  previousImage: ImageSummary | undefined,
): RootVolumeDraft | null {
  if (!rootVolume) return null;
  const minimum = minRootSizeOf(image);
  const size = Number(rootVolume.size);
  const isChosen =
    rootVolume.isSizeTyped || !previousImage || size !== minRootSizeOf(previousImage);
  const keepsSize = isChosen && Number.isFinite(size) && size >= minimum;
  return {
    ...rootVolume,
    deviceName: image?.rootDeviceName ?? rootVolume.deviceName,
    size: String(keepsSize ? size : minimum),
    isSizeTyped: rootVolume.isSizeTyped && keepsSize,
  };
}

/** "Add new volume": an empty gp3 volume on the next free device name. */
export function newDataVolume(usedDeviceNames: readonly string[]): DataVolumeDraft {
  const limits = limitsOf('gp3');
  return {
    id: crypto.randomUUID(),
    sourceIndex: null,
    deviceName: nextDeviceName(usedDeviceNames),
    snapshotId: null,
    volumeType: 'gp3',
    size: String(DEFAULT_VOLUME_SIZE_GIB),
    iops: String(limits.iops?.default ?? ''),
    throughput: String(limits.throughput?.default ?? ''),
    encrypted: false,
    kmsKeyId: '',
    deleteOnTermination: true,
  };
}

function volumeSettingsOf(volume: RootVolumeDraft) {
  const limits = limitsOf(volume.volumeType);
  return {
    sourceIndex: volume.sourceIndex ?? undefined,
    deviceName: volume.deviceName.trim(),
    sizeGiB: volume.size ? Number(volume.size) : undefined,
    iops: limits.iops ? Number(volume.iops) : undefined,
    throughput: limits.throughput ? Number(volume.throughput) : undefined,
    encrypted: volume.encrypted,
    kmsKeyId: volume.encrypted && volume.kmsKeyId ? volume.kmsKeyId : undefined,
    deleteOnTermination: volume.deleteOnTermination,
  };
}

export function toRootVolumeInput(rootVolume: RootVolumeDraft | null): RootVolumeInput | undefined {
  if (!rootVolume) return undefined;
  return {
    ...volumeSettingsOf(rootVolume),
    volumeType: rootVolume.volumeType as RootVolumeType,
  };
}

export function toDataVolumeInputs(
  volumes: readonly DataVolumeDraft[],
): DataVolumeInput[] | undefined {
  if (volumes.length === 0) return undefined;
  return volumes.map((volume) => ({
    ...volumeSettingsOf(volume),
    volumeType: volume.volumeType,
    snapshotId: volume.snapshotId ?? undefined,
  }));
}

function draftFromBlockDevice(
  device: LaunchTemplateBlockDevice,
  volumeType: VolumeTypeName,
): Omit<RootVolumeDraft, 'sourceIndex' | 'deviceName' | 'size'> {
  const limits = limitsOf(volumeType);
  return {
    volumeType,
    iops: String(device.iops ?? limits.iops?.default ?? ''),
    throughput: String(device.throughput ?? limits.throughput?.default ?? ''),
    encrypted: device.encrypted ?? false,
    kmsKeyId: device.kmsKeyId ?? '',
    deleteOnTermination: device.deleteOnTermination ?? true,
  };
}

/** The volumes of a template version: the one on the AMI's root device, and the others. */
export function volumesFromTemplate(
  blockDevices: readonly LaunchTemplateBlockDevice[],
  image: ImageSummary | undefined,
): { rootVolume: RootVolumeDraft | null; additionalVolumes: DataVolumeDraft[] } {
  const rootDevices = image?.rootDeviceName ? [image.rootDeviceName] : COMMON_ROOT_DEVICES;
  // The form has no fields for the others, which the API keeps as they are
  const volumes = blockDevices
    .map((device, sourceIndex) => ({ ...device, sourceIndex }))
    .filter((device) => device.isEbs);
  const root = volumes.find((device) => rootDevices.includes(device.deviceName ?? ''));
  const rootType = isRootVolumeType(root?.volumeType) ? root.volumeType : rootVolumeTypeOf(image);
  return {
    rootVolume: root
      ? {
          ...draftFromBlockDevice(root, rootType),
          sourceIndex: root.sourceIndex,
          deviceName: root.deviceName ?? DEFAULT_ROOT_DEVICE,
          size: String(root.volumeSizeGiB ?? minRootSizeOf(image)),
        }
      : null,
    additionalVolumes: volumes
      .filter((device) => device !== root)
      .map((device) => ({
        ...draftFromBlockDevice(device, dataVolumeTypeOf(device.volumeType)),
        id: crypto.randomUUID(),
        sourceIndex: device.sourceIndex,
        deviceName: device.deviceName ?? '',
        snapshotId: device.snapshotId,
        size: device.volumeSizeGiB === null ? '' : String(device.volumeSizeGiB),
      })),
  };
}

export function validateRootVolume(
  rootVolume: RootVolumeDraft,
  minRootSizeGiB: number,
): VolumeSettingsErrors | undefined {
  const errors = validateVolumeSettings(rootVolume);
  const size = Number(rootVolume.size);
  if (!errors.size && size < minRootSizeGiB) {
    errors.size = `The size must be at least ${minRootSizeGiB} GiB, the size of the AMI's root snapshot.`;
  }
  return Object.keys(errors).length > 0 ? errors : undefined;
}

/** /dev/sdf and /dev/xvdf are one device to an instance. */
export function deviceKey(deviceName: string): string {
  return deviceName
    .trim()
    .replace(/^\/dev\//, '')
    .replace(/^xvd/, 'sd');
}

function deviceNameError(deviceName: string, usedDeviceNames: readonly string[]) {
  if (!deviceName.trim()) return 'Enter a device name.';
  if (!DEVICE_NAME_PATTERN.test(deviceName.trim())) {
    return 'Enter a device name such as /dev/sdf or xvdf.';
  }
  return usedDeviceNames.some((used) => deviceKey(used) === deviceKey(deviceName))
    ? 'Another volume of this instance uses the device name.'
    : undefined;
}

/** One entry per volume, null for a valid one; undefined when all are valid. */
export function validateDataVolumes(
  volumes: readonly DataVolumeDraft[],
  reservedDeviceNames: readonly string[],
): Array<DataVolumeErrors | null> | undefined {
  const errors = volumes.map((volume, index): DataVolumeErrors | null => {
    const { size, ...others } = validateVolumeSettings(volume);
    // A volume from a snapshot takes the snapshot's size when none is given
    const sizeError = volume.snapshotId && !volume.size ? undefined : size;
    const deviceName = deviceNameError(volume.deviceName, [
      ...reservedDeviceNames,
      ...volumes.slice(0, index).map((other) => other.deviceName),
    ]);
    const found = {
      ...others,
      ...(sizeError ? { size: sizeError } : {}),
      ...(deviceName ? { deviceName } : {}),
    };
    return Object.keys(found).length > 0 ? found : null;
  });
  return errors.some(Boolean) ? errors : undefined;
}

/** The Summary's "Storage (volumes)" line. */
export function storageSummary(
  rootVolume: RootVolumeDraft | null,
  additionalVolumes: readonly DataVolumeDraft[] = [],
): string {
  const sizes = [
    ...(rootVolume ? [rootVolume.size] : []),
    ...additionalVolumes.map((volume) => volume.size),
  ].map((size) => Number(size) || 0);
  if (sizes.length === 0) return '-';
  return `${sizes.length} volume(s) - ${sizes.reduce((total, size) => total + size, 0)} GiB`;
}
