import { EMPTY_VALUE } from '../../../config';
import { formatNumber, routingPolicyLabel } from '../route53-format';
import type { DnsRecord, RecordProtection, RecordRouting } from '../route53-types';
import { DEFAULT_LOCATION } from './fields/policy-options';
import { protectionKey, protectionKeyOf, recordKey } from './record-names';

/** A record with its columns as text, for the filter and the sorting. */
export interface RecordRow {
  /** Name, type and record ID together. */
  key: string;
  record: DnsRecord;
  name: string;
  type: string;
  policy: string;
  differentiator: string;
  alias: 'Yes' | 'No';
  /** The values, one on each line, or the target of an alias. */
  target: string;
  ttl: string;
  healthCheckId: string;
  evaluateTargetHealth: string;
  recordId: string;
  isProtected: boolean;
  /** Empty until the protections are loaded. */
  protection: string;
}

/** What tells the record apart from the others of its policy, as the console shows it. */
export function differentiatorOf(routing: RecordRouting): string {
  switch (routing.policy) {
    case 'simple':
    case 'multivalue':
      return '';
    case 'weighted':
      return String(routing.weight);
    case 'latency':
      return routing.region;
    case 'failover':
      return routing.role === 'PRIMARY' ? 'Primary' : 'Secondary';
    case 'geolocation': {
      const { continentCode, countryCode, subdivisionCode } = routing;
      if (countryCode === DEFAULT_LOCATION) return 'Default';
      return [continentCode, countryCode, subdivisionCode].filter(Boolean).join(' - ');
    }
    case 'geoproximity': {
      const { awsRegion, localZoneGroup, coordinates, bias } = routing;
      const place =
        awsRegion ??
        localZoneGroup ??
        (coordinates ? `${coordinates.latitude}, ${coordinates.longitude}` : '');
      return bias === 0 ? place : `${place} (bias ${bias})`;
    }
    case 'ip-based':
      return routing.locationName === DEFAULT_LOCATION ? 'Default' : routing.locationName;
    case 'az-affinity':
      return routing.locationId ?? routing.locationType;
  }
}

export function toRecordRows(
  records: readonly DnsRecord[],
  protections: readonly RecordProtection[] | undefined,
): RecordRow[] {
  const protectedKeys = protections && new Set(protections.map(protectionKey));
  return records.map((record) => {
    const isProtected = protectedKeys?.has(protectionKeyOf(record)) ?? false;
    return {
      key: recordKey(record),
      record,
      name: record.name,
      type: record.type,
      policy: routingPolicyLabel(record.routing),
      differentiator: differentiatorOf(record.routing),
      alias: record.alias ? 'Yes' : 'No',
      target: record.alias ? record.alias.dnsName : record.values.join('\n'),
      ttl: record.ttl === null ? '' : formatNumber(record.ttl),
      healthCheckId: record.healthCheckId ?? '',
      evaluateTargetHealth: record.alias ? (record.alias.evaluateTargetHealth ? 'Yes' : 'No') : '',
      recordId: record.setIdentifier ?? '',
      isProtected,
      protection: protectedKeys ? (isProtected ? 'Protected' : 'Not protected') : '',
    };
  });
}

/** By name, type and record ID, so that the order is the same after every refresh. */
export function compareRows(left: RecordRow, right: RecordRow): number {
  return (
    left.name.localeCompare(right.name) ||
    left.type.localeCompare(right.type) ||
    left.recordId.localeCompare(right.recordId)
  );
}

export function textOrDash(text: string): string {
  return text || EMPTY_VALUE;
}
