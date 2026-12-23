import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import type { DedicatedHost } from './dedicated-host-types';

const XEN = 'xen';
const PERCENT = 100;
export const MAX_ALLOCATED_HOSTS = 100;

export const ENABLED = 'Enabled';
export const DISABLED = 'Disabled';

export function enabledLabel(isEnabled: boolean): string {
  return isEnabled ? ENABLED : DISABLED;
}

/** A released host stays in the list, but nothing about it can change any more. */
export function isReleased(host: DedicatedHost): boolean {
  return host.state?.startsWith('released') ?? false;
}

export function canRelease(host: DedicatedHost): boolean {
  return !isReleased(host) && host.instances.length === 0;
}

export function usedVcpus(host: DedicatedHost): number {
  return Math.max(0, (host.totalVcpus ?? 0) - (host.availableVcpus ?? 0));
}

/** The share of the vCPUs that instances use, from 0 to 100. */
export function vcpuUtilization(host: DedicatedHost): number {
  return host.totalVcpus ? Math.round((usedVcpus(host) / host.totalVcpus) * PERCENT) : 0;
}

/** For example "2 of 96 (2%)"; null for a host without capacity data. */
export function vcpuUtilizationText(host: DedicatedHost): string | null {
  if (!host.totalVcpus) return null;
  return `${usedVcpus(host)} of ${host.totalVcpus} (${vcpuUtilization(host)}%)`;
}

export function supportsHosts(type: InstanceTypeSummary): boolean {
  return type.details.dedicatedHostSupport === true;
}

export function hostTypesOfFamily(
  types: readonly InstanceTypeSummary[],
  family: string | null,
): InstanceTypeSummary[] {
  return types.filter((type) => type.family === family && supportsHosts(type));
}

/** The families with at least one type that runs on a Dedicated Host, in alphabetical order. */
export function hostFamilies(types: readonly InstanceTypeSummary[]): string[] {
  const families = new Set(types.filter(supportsHosts).map((type) => type.family));
  return [...families].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Families on Xen, and those with one type only, give a host for a single instance type. */
export function supportsMultipleTypes(familyTypes: readonly InstanceTypeSummary[]): boolean {
  return familyTypes.length > 1 && familyTypes.every((type) => type.details.hypervisor !== XEN);
}

/** The zones that offer at least one of the types. */
export function zonesOf(types: readonly InstanceTypeSummary[]): string[] {
  return [...new Set(types.flatMap((type) => type.availabilityZones))].sort();
}
