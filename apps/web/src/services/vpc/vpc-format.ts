import { MISSING_VALUE } from '../ec2/ec2-format';

/**
 * Formats the VPC pages share. EC2's formatValue and formatStateLabel ("available" becomes
 * "Available") live in ../ec2/ec2-format and are used as they are.
 */

/** "vpc-0abc | my-vpc" where the console shows an ID with its Name tag, or the bare ID. */
export function formatIdWithName(id: string | null | undefined, name: string | null | undefined) {
  if (!id) return MISSING_VALUE;
  return name ? `${id} | ${name}` : id;
}

/** "use1-az1 (us-east-1a)", as the console shows an Availability Zone. */
export function formatAvailabilityZone(
  zoneName: string | null | undefined,
  zoneId: string | null | undefined,
): string {
  if (!zoneName) return MISSING_VALUE;
  return zoneId ? `${zoneId} (${zoneName})` : zoneName;
}

export function formatEnabled(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return MISSING_VALUE;
  return value ? 'Enabled' : 'Disabled';
}

export function formatYesNo(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return MISSING_VALUE;
  return value ? 'Yes' : 'No';
}

/** Block Public Access mode as the console capitalises it: "off" is "Off". */
export function formatBlockPublicAccess(mode: string | null | undefined): string {
  if (!mode) return MISSING_VALUE;
  if (mode === 'off') return 'Off';
  return mode
    .split('-')
    .map((part, index) => (index === 0 ? `${part.charAt(0).toUpperCase()}${part.slice(1)}` : part))
    .join('-');
}
