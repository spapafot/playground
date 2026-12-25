import type { TabsProps } from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';

/** The detail pages' tabs, in the console's order; the open tab is kept in `?tab=`. */
export const DATABASE_TAB_IDS = [
  'connectivity',
  'logs',
  'configuration',
  'maintenance',
  'zero-etl',
  'tags',
  'recommendations',
] as const;
export type DatabaseTabId = (typeof DATABASE_TAB_IDS)[number];

export const DATABASE_TAB_SEARCH_PARAM = 'tab';
const DEFAULT_TAB: DatabaseTabId = 'connectivity';

export const DATABASE_TAB_LABELS: Record<DatabaseTabId, string> = {
  connectivity: 'Connectivity & security',
  logs: 'Logs & events',
  configuration: 'Configuration',
  maintenance: 'Maintenance & backups',
  'zero-etl': 'Zero-ETL integrations',
  tags: 'Tags',
  recommendations: 'Recommendations',
};

export function databaseTab(id: DatabaseTabId, content: ReactNode): TabsProps.Tab {
  return { id, label: DATABASE_TAB_LABELS[id], content };
}

/** The tab of the address, or the first one when this database does not have it. */
export function readDatabaseTab(
  searchParams: URLSearchParams,
  { hasZeroEtl }: { hasZeroEtl: boolean },
): DatabaseTabId {
  const tab = searchParams.get(DATABASE_TAB_SEARCH_PARAM);
  if (tab === 'zero-etl' && !hasZeroEtl) return DEFAULT_TAB;
  return DATABASE_TAB_IDS.find((id) => id === tab) ?? DEFAULT_TAB;
}

export function databaseTabPath(databasePath: string, tab: DatabaseTabId): string {
  return tab === DEFAULT_TAB ? databasePath : `${databasePath}?${DATABASE_TAB_SEARCH_PARAM}=${tab}`;
}
