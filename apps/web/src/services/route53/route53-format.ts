import type { HostedZone, HostedZoneTier, RecordRouting, RoutingPolicy } from './route53-types';

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

const TIER_LABELS: Record<HostedZoneTier, string> = { STANDARD: 'Standard', ADVANCED: 'Advanced' };

export function tierLabel(tier: HostedZoneTier): string {
  return TIER_LABELS[tier];
}

export function zoneTypeLabel(zone: Pick<HostedZone, 'isPrivate'>): 'Public' | 'Private' {
  return zone.isPrivate ? 'Private' : 'Public';
}

/** "Route 53" for a zone that a user made, otherwise the service that made it. */
export function createdByLabel(zone: Pick<HostedZone, 'createdByService'>): string {
  return zone.createdByService ?? 'Route 53';
}

/** "172,800", as the console writes a TTL. */
export function formatNumber(value: number): string {
  return NUMBER_FORMAT.format(value);
}

export const ROUTING_POLICY_LABELS: Record<RoutingPolicy, string> = {
  simple: 'Simple',
  weighted: 'Weighted',
  geolocation: 'Geolocation',
  latency: 'Latency',
  failover: 'Failover',
  multivalue: 'Multivalue answer',
  'ip-based': 'IP-based',
  geoproximity: 'Geoproximity',
  'az-affinity': 'AZ affinity',
};

export function routingPolicyLabel(routing: RecordRouting): string {
  return ROUTING_POLICY_LABELS[routing.policy];
}
