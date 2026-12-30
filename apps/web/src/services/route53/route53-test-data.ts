import type { MockApiRequest } from '../../test/test-utils';
import type { DnsRecord, HostedZone, HostedZoneDetail } from './route53-types';

export const ZONE_ID = 'Z00000000000000000001';
export const ZONE_URL = `/api/route53/hosted-zones/${ZONE_ID}`;
export const ZONE_PATH = `/route53/hosted-zones/${ZONE_ID}`;

export function hostedZone(change: Partial<HostedZone> = {}): HostedZone {
  return {
    id: ZONE_ID,
    name: 'shop.test',
    isPrivate: false,
    tier: 'STANDARD',
    recordCount: 4,
    description: 'The shop',
    createdByService: null,
    ...change,
  };
}

export function zoneDetail(change: Partial<HostedZoneDetail> = {}): HostedZoneDetail {
  return {
    ...hostedZone(),
    nameServers: ['ns-1.example.com', 'ns-2.example.org'],
    vpcs: [],
    isPublicDnsFallbackEnabled: false,
    acceleratedRecovery: { status: 'DISABLED', failureReason: null },
    changeHistory: { isEnabled: false, retentionStartsAt: null },
    guardrails: { NS_FORMAT_CHECK: 'DISABLED', NS_DELEGATION_AUTHORITY_CHECK: 'DISABLED' },
    ...change,
  };
}

export function dnsRecord(change: Partial<DnsRecord> = {}): DnsRecord {
  return {
    name: 'www.shop.test',
    type: 'A',
    setIdentifier: null,
    ttl: 300,
    values: ['203.0.113.1'],
    alias: null,
    routing: { policy: 'simple' },
    healthCheckId: null,
    trafficPolicyInstanceId: null,
    ...change,
  };
}

export const NS_RECORD = dnsRecord({
  name: 'shop.test',
  type: 'NS',
  ttl: 172_800,
  values: ['ns-1.example.com.', 'ns-2.example.org.'],
});
/** Two records of one name and type, which only their record ID tells apart. */
export const HEAVY_RECORD = dnsRecord({
  name: 'shares.shop.test',
  setIdentifier: 'heavy',
  ttl: 45,
  values: ['203.0.113.10'],
  routing: { policy: 'weighted', weight: 75 },
  healthCheckId: 'hc-1',
});
export const LIGHT_RECORD = dnsRecord({
  name: 'shares.shop.test',
  setIdentifier: 'light',
  ttl: 45,
  values: ['203.0.113.20'],
  routing: { policy: 'weighted', weight: 25 },
});

interface ZoneState {
  zone: HostedZoneDetail;
  records: DnsRecord[];
}

/** The routes of the page of a zone. Change `state` to change what the next read answers. */
export function zoneRoutes(state: ZoneState) {
  return {
    [ZONE_URL]: () => ({ body: { hostedZone: state.zone } }),
    [`${ZONE_URL}/records`]: ({ method }: MockApiRequest) =>
      method === 'GET' ? { body: { records: state.records } } : { status: 204 },
    [`${ZONE_URL}/records/delete`]: { status: 204 },
    [`${ZONE_URL}/record-protections`]: { body: { protections: [] } },
    [`/api/route53/tags/hostedzone/${ZONE_ID}`]: { body: { tags: { team: 'web' } } },
    '/api/route53/health-checks': { body: { healthChecks: [] } },
  };
}
