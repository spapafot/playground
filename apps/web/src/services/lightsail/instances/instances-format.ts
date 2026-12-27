import { EMPTY_VALUE } from '../../../config';
import { formatMemory, formatStorage, formatVcpus } from '../lightsail-format';
import type { InstanceSummary } from '../lightsail-types';

// Lightsail's device names for additional disks; it hands out /dev/xvdf first
const DISK_DEVICE_LETTERS = 'fghijklmnopbcde';
const TRAILING_NUMBER = /^(.*-)(\d+)$/;
const INVALID_NAME_CHARACTERS = /[^\w-]+/g;

/** The instance card and header line: "1 GB RAM, 2 vCPUs, 40 GB SSD". */
export function formatPlan(
  instance: Pick<InstanceSummary, 'ramSizeInGb' | 'cpuCount' | 'diskSizeInGb'>,
) {
  if (instance.ramSizeInGb === null || instance.cpuCount === null) return EMPTY_VALUE;
  const disk =
    instance.diskSizeInGb === null ? '' : `, ${formatStorage(instance.diskSizeInGb)} SSD`;
  return `${formatMemory(instance.ramSizeInGb)} RAM, ${formatVcpus(instance.cpuCount)}${disk}`;
}

/** An operation type as the History tab shows it: "PutInstancePublicPorts" -> "Put instance public ports". */
export function formatOperationType(operationType: string | null): string {
  if (!operationType) return EMPTY_VALUE;
  const words = operationType.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The create form's default name, from the blueprint name with what Lightsail names refuse
 * replaced: "Ubuntu 24 04" -> "Ubuntu_24_04-1", as the console does for "Amazon_Linux_2023-1".
 */
export function defaultInstanceName(blueprintName: string): string {
  const base = blueprintName
    .trim()
    .replace(INVALID_NAME_CHARACTERS, '_')
    .replace(/^_+|_+$/g, '');
  return `${base || 'Instance'}-1`;
}

/**
 * The names for several instances from one name (convention, the console's pattern was not
 * captured): a trailing number counts up ("Ubuntu-1" -> Ubuntu-1, Ubuntu-2), otherwise -1, -2 ...
 * is appended. One instance keeps the name as typed.
 */
export function instanceNamesFor(name: string, count: number): string[] {
  const trimmed = name.trim();
  if (count <= 1) return [trimmed];
  const numbered = TRAILING_NUMBER.exec(trimmed);
  const prefix = numbered ? (numbered[1] ?? '') : `${trimmed}-`;
  const first = numbered ? Number(numbered[2]) : 1;
  return Array.from({ length: count }, (_, index) => `${prefix}${first + index}`);
}

/** The next device path for an attached disk, or null when every path is taken. */
export function nextDiskPath(usedPaths: readonly (string | null)[]): string | null {
  const used = new Set(usedPaths);
  const letter = [...DISK_DEVICE_LETTERS].find((candidate) => !used.has(`/dev/xvd${candidate}`));
  return letter ? `/dev/xvd${letter}` : null;
}

/** "Ubuntu 24 04", or the blueprint id when the instance has no name for it. */
export function formatBlueprint(instance: Pick<InstanceSummary, 'blueprintName' | 'blueprintId'>) {
  return instance.blueprintName ?? instance.blueprintId ?? EMPTY_VALUE;
}

const IP_ADDRESS_TYPES: Record<string, string> = {
  dualstack: 'Dual-stack',
  ipv4: 'IPv4-only',
  ipv6: 'IPv6-only',
};

/** The network type as the console names it: dualstack -> "Dual-stack". */
export function formatIpAddressType(ipAddressType: string | null): string {
  if (!ipAddressType) return EMPTY_VALUE;
  return IP_ADDRESS_TYPES[ipAddressType] ?? ipAddressType;
}

/** A resource name that is only shown, never sent: a dash for a missing value. */
export function orDash(value: string | null | undefined): string {
  return value ? value : EMPTY_VALUE;
}

/** A static IP replaces the public IPv4 address, which an IPv6-only instance lacks. */
export function canTakeStaticIp({
  isStaticIp,
  ipAddressType,
}: Pick<InstanceSummary, 'isStaticIp' | 'ipAddressType'>): boolean {
  return !isStaticIp && ipAddressType !== 'ipv6';
}
