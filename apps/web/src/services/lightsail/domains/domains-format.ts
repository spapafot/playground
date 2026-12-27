import { EMPTY_VALUE } from '../../../config';
import type { DomainEntrySummary, DomainSummary } from './domains-types';

const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_LABEL_LENGTH = 63;
const ZONE_LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const RESOURCE_NAME_PATTERN = /^\w[\w-]*\w$/;
const MAX_RESOURCE_NAME_LENGTH = 255;
const DEFAULT_CERTIFICATE_NAME_PREFIX = 'Certificate-';
/** A certificate covers its primary domain and at most 9 more. */
export const MAX_ALTERNATIVE_NAMES = 9;

// Lightsail writes these records of the zone itself when it creates the zone
const ZONE_OWN_RECORD_TYPES: readonly string[] = ['NS', 'SOA'];

function isZoneOwnRecord(zoneName: string, entry: DomainEntrySummary): boolean {
  return entry.name === zoneName && ZONE_OWN_RECORD_TYPES.includes(entry.type);
}

/** The records the user manages: every record but the zone's own NS and SOA records. */
export function userRecords(domain: DomainSummary): DomainEntrySummary[] {
  return domain.entries.filter((entry) => !isZoneOwnRecord(domain.name, entry));
}

/** The name servers of the zone, without the dot that ends a full DNS name. */
export function zoneNameServers(domain: DomainSummary): string[] {
  return domain.entries
    .filter((entry) => entry.type === 'NS' && isZoneOwnRecord(domain.name, entry))
    .map((entry) => entry.target.replace(/\.$/, ''));
}

/** "1 record", "3 records". */
export function formatRecordCount(count: number): string {
  return `${count} ${count === 1 ? 'record' : 'records'}`;
}

/** The filter's count text: "1 match", "2 matches". */
export function matchCountText(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}

/**
 * A DNS zone or certificate domain: at least two labels of lower-case letters, digits and
 * hyphens. The emulator issues certificates for "*.example.com" too, but AWS does not.
 */
export function isDomainName(value: string): boolean {
  if (value.length === 0 || value.length > MAX_DOMAIN_NAME_LENGTH) return false;
  const labels = value.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => label.length <= MAX_LABEL_LENGTH && ZONE_LABEL_PATTERN.test(label))
  );
}

export function domainNameError(value: string): string | null {
  if (!value) return 'Enter a domain name.';
  return isDomainName(value)
    ? null
    : 'Enter a domain name such as example.com: lower-case letters, numbers and hyphens, with dots between the parts.';
}

/** A Lightsail resource name (certificates): letters, digits, "_" and "-". */
export function certificateNameError(
  name: string,
  existingNames: readonly string[],
): string | null {
  if (!name) return 'Enter a certificate name.';
  if (name.length > MAX_RESOURCE_NAME_LENGTH || !RESOURCE_NAME_PATTERN.test(name)) {
    return 'The certificate name must be 2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number.';
  }
  if (existingNames.includes(name)) return `A certificate named ${name} already exists.`;
  return null;
}

/** "Certificate-1", or the first "Certificate-<n>" that no certificate uses. */
export function nextCertificateName(existingNames: readonly string[]): string {
  const taken = new Set(existingNames.map((name) => name.toLowerCase()));
  let number = 1;
  while (taken.has(`${DEFAULT_CERTIFICATE_NAME_PREFIX}${number}`.toLowerCase())) number += 1;
  return `${DEFAULT_CERTIFICATE_NAME_PREFIX}${number}`;
}

/** The Attached resource column: "-" or "2 resources". */
export function formatAttachedResources(count: number): string {
  if (count === 0) return EMPTY_VALUE;
  return `${count} ${count === 1 ? 'resource' : 'resources'}`;
}
