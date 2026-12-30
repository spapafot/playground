import type { DnsRecord, HostedZone, RecordProtection } from '../route53-types';

type ZoneName = Pick<HostedZone, 'name'>;

/** The same for every way to write a name, which Route 53 stores in lower case. */
function toNameKey(name: string): string {
  return name.replace(/\.$/, '').toLowerCase();
}

/**
 * The key of a record: name, type and record ID. The records of a routing policy have the same
 * name and type, so without the record ID one of them would stand for all.
 */
export function recordKey(record: Pick<DnsRecord, 'name' | 'type' | 'setIdentifier'>): string {
  return JSON.stringify([toNameKey(record.name), record.type, record.setIdentifier]);
}

/** The key of what a protection covers: all records of one name and type. */
export function protectionKey({
  recordName,
  recordType,
}: Pick<RecordProtection, 'recordName' | 'recordType'>): string {
  return JSON.stringify([toNameKey(recordName), recordType]);
}

export function protectionKeyOf(record: Pick<DnsRecord, 'name' | 'type'>): string {
  return protectionKey({ recordName: record.name, recordType: record.type });
}

/** What stands before the name of the zone, "" for the zone's own name. */
export function toSubdomain(name: string, zone: ZoneName): string {
  if (toNameKey(name) === toNameKey(zone.name)) return '';
  const suffix = `.${zone.name}`;
  return toNameKey(name).endsWith(toNameKey(suffix)) ? name.slice(0, -suffix.length) : name;
}

export function toFullName(subdomain: string, zone: ZoneName): string {
  const text = subdomain.trim();
  return text ? `${text}.${zone.name}` : zone.name;
}

/** The NS and SOA records that belong to the zone itself. Route 53 keeps them. */
export function isZoneRecord(record: Pick<DnsRecord, 'name' | 'type'>, zone: ZoneName): boolean {
  return (
    (record.type === 'NS' || record.type === 'SOA') &&
    toNameKey(record.name) === toNameKey(zone.name)
  );
}

/** "www.example.com (heavy)", for messages and labels. */
export function recordLabel(record: Pick<DnsRecord, 'name' | 'type' | 'setIdentifier'>): string {
  const recordId = record.setIdentifier === null ? '' : ` (${record.setIdentifier})`;
  return `${record.type} record ${record.name}${recordId}`;
}
