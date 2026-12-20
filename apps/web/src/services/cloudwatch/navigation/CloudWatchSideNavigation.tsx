import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';

import { findActiveNavigationHref } from '../../../shell/active-route';
import type { RouteChromeProps } from '../../types';
import { useFavoriteDashboards } from '../dashboards/dashboard-favorites';
import { favoritesAndRecentsSection } from './favorites-section';
import { useRecentDashboards } from './recent-dashboards';

/**
 * CloudWatch's side nav with "Favorites and recents" on top. The active link is picked from the
 * service's own items, so a dashboard listed in the section never takes it from "Dashboards".
 */
export function CloudWatchSideNavigation({
  defaultItems,
  render,
}: RouteChromeProps<SideNavigationProps.Item>) {
  const { names: favorites } = useFavoriteDashboards();
  const recents = useRecentDashboards();
  const { pathname } = useLocation();
  const items = useMemo(
    () => [favoritesAndRecentsSection(favorites, recents), ...defaultItems],
    [favorites, recents, defaultItems],
  );
  return render(items, findActiveNavigationHref(defaultItems, pathname));
}
