import type { HostedZone } from '../route53-types';

export const ZONE_TAB_PARAM = 'tab';

export const ZONE_TAB_TITLES = {
  records: 'Records',
  tags: 'Hosted zone tags',
} as const;
export type ZoneTabId = keyof typeof ZONE_TAB_TITLES;

/** Tabs that only a public zone has. */
const PUBLIC_TABS: readonly ZoneTabId[] = [];

export function zoneTabsFor(zone: Pick<HostedZone, 'isPrivate'>): ZoneTabId[] {
  const tabs = Object.keys(ZONE_TAB_TITLES) as ZoneTabId[];
  return tabs.filter((tab) => !zone.isPrivate || !PUBLIC_TABS.includes(tab));
}

/** The tab of the address, or the first one when the zone doesn't have it. */
export function readZoneTab(
  searchParams: URLSearchParams,
  zone: Pick<HostedZone, 'isPrivate'>,
): ZoneTabId {
  const requested = searchParams.get(ZONE_TAB_PARAM);
  return zoneTabsFor(zone).find((tab) => tab === requested) ?? 'records';
}
