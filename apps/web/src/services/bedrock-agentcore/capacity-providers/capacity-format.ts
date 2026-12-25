import { EMPTY_VALUE } from '../../../config';
import type { OperatingSystem, VolumeType } from './capacity-types';

/** Shown on every page of this area and next to the field of the agent forms. */
export const CAPACITY_LIMITATION =
  'The emulator keeps capacity providers but starts no EC2 instances: an agent that uses one runs like any other agent.';

export const OPERATING_SYSTEM_LABELS: Record<OperatingSystem, string> = {
  LINUX_ARM64: 'Linux (Arm64)',
  LINUX_X86_64: 'Linux (x86_64)',
};

export const VOLUME_TYPES: readonly VolumeType[] = [
  'gp3',
  'gp2',
  'io1',
  'io2',
  'st1',
  'sc1',
  'standard',
];

/** The settings without a field, as the API names them. */
const OTHER_SETTING_LABELS: Record<string, string> = {
  ephemeralVolumes: 'instance store volumes',
  monitoring: 'monitoring',
  licenseSpecifications: 'license configurations',
  capacityReservationSpecification: 'Capacity Reservation',
  sshKeyName: 'SSH key pair',
  instanceProfileArn: 'instance profile',
  propagatedTags: 'propagated tags',
  cpuOptions: 'CPU options',
  rootVolume: 'type, performance and encryption of the root volume',
  volumes: 'performance and encryption of the volumes',
};

export function formatOperatingSystem(operatingSystem: OperatingSystem | null): string {
  if (!operatingSystem) return EMPTY_VALUE;
  // A value that is newer than Playground stays readable
  return OPERATING_SYSTEM_LABELS[operatingSystem] ?? operatingSystem;
}

export function formatOtherSettings(names: readonly string[]): string {
  return names.map((name) => OTHER_SETTING_LABELS[name] ?? name).join(', ');
}

export function formatGib(size: number | null): string {
  return size === null ? EMPTY_VALUE : `${size} GiB`;
}

/** The ID at the end of ".../capacity-provider/<id>". */
export function capacityProviderId(arn: string): string {
  return arn.split('/').at(-1) ?? arn;
}
