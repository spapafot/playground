import { EMPTY_VALUE } from '../../../config';
import type {
  Monitoring,
  OperatingSystem,
  OtherLaunchSettings,
  ReservationPreference,
  VolumeType,
} from './capacity-types';

/** Shown on every page of this area and next to the field of the agent forms. */
export const CAPACITY_LIMITATION =
  'The emulator keeps capacity providers but starts no EC2 instances: an agent that uses one runs like any other agent.';

export const OPERATING_SYSTEM_LABELS: Record<OperatingSystem, string> = {
  LINUX_X86_64: 'Linux (64-bit x86)',
  LINUX_ARM64: 'Linux (64-bit Arm)',
};

export const MONITORING_LABELS: Record<Monitoring, string> = {
  BASIC: 'Basic',
  DETAILED: 'Detailed',
};

export const RESERVATION_PREFERENCE_LABELS: Record<ReservationPreference, string> = {
  none: 'Use on-demand',
  open: 'Use reservation if available, otherwise use on-demand',
  'capacity-reservations-only': 'Use reserved only',
};

const VOLUME_TYPES: readonly VolumeType[] = ['gp3', 'gp2', 'io1', 'io2', 'st1', 'sc1', 'standard'];

const VOLUME_TYPE_LABELS: Record<VolumeType, string> = {
  gp3: 'General purpose SSD (gp3)',
  gp2: 'General purpose SSD (gp2)',
  io1: 'Provisioned IOPS SSD (io1)',
  io2: 'Provisioned IOPS SSD (io2)',
  st1: 'Throughput optimized HDD (st1)',
  sc1: 'Cold HDD (sc1)',
  standard: 'Magnetic (standard)',
};

export function volumeTypeOption(type: VolumeType) {
  return { value: type, label: VOLUME_TYPE_LABELS[type] };
}

export const VOLUME_TYPE_OPTIONS = VOLUME_TYPES.map(volumeTypeOption);

/** The settings without a field, as the API names them. */
const OTHER_SETTING_LABELS: Record<string, string> = {
  ephemeralVolumes: 'instance store volumes',
  licenseSpecifications: 'license configurations',
  propagatedTags: 'propagated tags',
};

export function formatOperatingSystem(operatingSystem: OperatingSystem | null): string {
  if (!operatingSystem) return EMPTY_VALUE;
  // A value that is newer than Playground stays readable
  return OPERATING_SYSTEM_LABELS[operatingSystem] ?? operatingSystem;
}

/** The names of the settings without a field, or an empty text when there are none. */
export function formatOtherSettings(settings: OtherLaunchSettings): string {
  return (
    Object.keys(settings)
      // Nested virtualization, the only CPU option, has a field
      .filter((name) => name !== 'cpuOptions')
      .map((name) => OTHER_SETTING_LABELS[name] ?? name)
      .join(', ')
  );
}

export function formatEncryption(encrypted: boolean | null | undefined): string {
  if (typeof encrypted !== 'boolean') return EMPTY_VALUE;
  return encrypted ? 'Encrypted' : 'Not encrypted';
}

export function formatIops(iops: number | null | undefined): string {
  return iops ? iops.toLocaleString('en-US') : EMPTY_VALUE;
}

export function formatThroughput(throughput: number | null | undefined): string {
  return throughput ? `${throughput} MiB/s` : EMPTY_VALUE;
}

export function formatGib(size: number | null | undefined): string {
  return typeof size !== 'number' ? EMPTY_VALUE : `${size} GiB`;
}

/** The ID at the end of ".../capacity-provider/<id>". */
export function capacityProviderId(arn: string): string {
  return arn.split('/').at(-1) ?? arn;
}
