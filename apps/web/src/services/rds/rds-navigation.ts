import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { rdsPaths } from './rds-paths';

function link(text: string, href: string): SideNavigationProps.Link {
  return { type: 'link', text, href };
}

/**
 * The console's side navigation (docs/screens/rds.md "Side navigation") with only the items
 * Playground builds, in console order. Left out: Custom engine versions (the emulator cannot
 * create one).
 */
export function buildRdsNavItems(): SideNavigationProps.Item[] {
  return [
    link('Dashboard', rdsPaths.dashboard),
    link('Databases', rdsPaths.databases),
    link('Query editor', rdsPaths.queryEditor),
    link('CloudWatch Database Insights', rdsPaths.databaseInsights),
    link('Snapshots', rdsPaths.snapshots),
    link('Exports in Amazon S3', rdsPaths.exports),
    link('Automated backups', rdsPaths.automatedBackups),
    link('Reserved instances', rdsPaths.reservedInstances),
    link('Capacity reservations', rdsPaths.capacityReservations),
    link('Proxies', rdsPaths.proxies),
    link('Subnet groups', rdsPaths.subnetGroups),
    link('Parameter groups', rdsPaths.parameterGroups),
    link('Option groups', rdsPaths.optionGroups),
    link('Zero-ETL integrations', rdsPaths.zeroEtl),
    link('Events', rdsPaths.events),
    link('Event subscriptions', rdsPaths.eventSubscriptions),
    link('Recommendations', rdsPaths.recommendations),
    link('Certificate update', rdsPaths.certificateUpdate),
  ];
}
