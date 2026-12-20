import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { cloudwatchPaths } from '../cloudwatch-paths';
import { CUSTOM_TAB_ID, DASHBOARDS_TAB_SEARCH_PARAM } from '../dashboards/dashboard-list-tabs';

export const FAVORITES_AND_RECENTS_TEXT = 'Favorites and recents';
export const FAVORITES_TEXT = 'Favorites';
export const RECENTLY_VISITED_TEXT = 'Recently visited';
export const NO_FAVORITES_TEXT = 'Star or open a dashboard to list it here';

// The custom dashboards tab, so the empty-state link never lights up with "Dashboards"
const CUSTOM_DASHBOARDS_PATH = `${cloudwatchPaths.dashboards}?${DASHBOARDS_TAB_SEARCH_PARAM}=${CUSTOM_TAB_ID}`;

function dashboardLinks(names: readonly string[]): SideNavigationProps.Link[] {
  return names.map((name) => ({ type: 'link', text: name, href: cloudwatchPaths.dashboard(name) }));
}

function namedSection(text: string, names: readonly string[]): SideNavigationProps.Section {
  return { type: 'section', text, defaultExpanded: true, items: dashboardLinks(names) };
}

/**
 * The side nav's "Favorites and recents" section: starred dashboards in the order they were
 * starred, then the recently visited ones, newest first. Groups without dashboards are left out.
 * A starred dashboard is listed only under Favorites: every link in a side nav needs its own href.
 */
export function favoritesAndRecentsSection(
  favorites: readonly string[],
  allRecents: readonly string[],
): SideNavigationProps.Section {
  const recents = allRecents.filter((name) => !favorites.includes(name));
  const items: SideNavigationProps.Item[] = [
    ...(favorites.length > 0 ? [namedSection(FAVORITES_TEXT, favorites)] : []),
    ...(recents.length > 0 ? [namedSection(RECENTLY_VISITED_TEXT, recents)] : []),
  ];
  return {
    type: 'section',
    text: FAVORITES_AND_RECENTS_TEXT,
    defaultExpanded: true,
    items:
      items.length > 0
        ? items
        : [{ type: 'link', text: NO_FAVORITES_TEXT, href: CUSTOM_DASHBOARDS_PATH }],
  };
}
