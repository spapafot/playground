import { EMPTY_VALUE } from '../../../config';
import type { RuntimePlatform, Volume } from './task-definitions-types';

const CPU_UNITS_PER_VCPU = 1024;
const MIB_PER_GB = 1024;

/** 0.25 reads ".25", as the console's task size options do. */
function formatQuantity(value: number): string {
  const text = String(Number(value.toFixed(3)));
  return text.startsWith('0.') ? text.slice(1) : text;
}

/** CPU units as the console names them: "1 vCPU", ".25 vCPU". */
export function formatCpuUnits(units: number | string | undefined): string {
  const count = Number(units);
  if (units === undefined || units === '' || !Number.isFinite(count)) return EMPTY_VALUE;
  return `${formatQuantity(count / CPU_UNITS_PER_VCPU)} vCPU`;
}

/** MiB as the console names them: "3 GB", ".5 GB". */
export function formatMemoryMib(mib: number | string | undefined): string {
  const count = Number(mib);
  if (mib === undefined || mib === '' || !Number.isFinite(count)) return EMPTY_VALUE;
  return `${formatQuantity(count / MIB_PER_GB)} GB`;
}

const OPERATING_SYSTEM_NAMES: Record<string, string> = {
  LINUX: 'Linux',
  WINDOWS_SERVER_2025_FULL: 'Windows Server 2025 Full',
  WINDOWS_SERVER_2025_CORE: 'Windows Server 2025 Core',
  WINDOWS_SERVER_2022_FULL: 'Windows Server 2022 Full',
  WINDOWS_SERVER_2022_CORE: 'Windows Server 2022 Core',
  WINDOWS_SERVER_2019_FULL: 'Windows Server 2019 Full',
  WINDOWS_SERVER_2019_CORE: 'Windows Server 2019 Core',
};

/** "Linux/X86_64", the console's Operating system/Architecture value. */
export function formatOperatingSystem(platform: RuntimePlatform | undefined): string {
  if (!platform?.operatingSystemFamily) return EMPTY_VALUE;
  const system =
    OPERATING_SYSTEM_NAMES[platform.operatingSystemFamily] ?? platform.operatingSystemFamily;
  return platform.cpuArchitecture ? `${system}/${platform.cpuArchitecture}` : system;
}

const COMPATIBILITY_NAMES: Record<string, string> = {
  FARGATE: 'Fargate',
  EC2: 'EC2',
  MANAGED_INSTANCES: 'Managed Instances',
  EXTERNAL: 'External',
};

/** The launch types a task definition requires, for "App environment". */
export function formatCompatibilities(compatibilities: string[] | undefined): string {
  if (!compatibilities || compatibilities.length === 0) return EMPTY_VALUE;
  return compatibilities.map((name) => COMPATIBILITY_NAMES[name] ?? name).join(', ');
}

export const BIND_MOUNT_LABEL = 'Bind mount';
export const LAUNCH_VOLUME_LABEL = 'Configure at deployment';
const OTHER_VOLUME_TYPES: Record<string, string> = {
  efsVolumeConfiguration: 'EFS',
  fsxWindowsFileServerVolumeConfiguration: 'FSx for Windows File Server',
  dockerVolumeConfiguration: 'Docker volume',
};

export function formatVolumeType(volume: Volume): string {
  if (volume.configuredAtLaunch) return LAUNCH_VOLUME_LABEL;
  const member = Object.keys(OTHER_VOLUME_TYPES).find((key) => volume[key] !== undefined);
  return (member && OTHER_VOLUME_TYPES[member]) ?? BIND_MOUNT_LABEL;
}

/** The role name at the end of an IAM role ARN; roles can sit under a path. */
export function roleNameOfArn(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

/** "web-app:3", how the console names one revision. */
export function formatRevisionName(family: string, revision: number | string): string {
  return `${family}:${revision}`;
}
