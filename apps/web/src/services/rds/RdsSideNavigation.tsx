import Badge from '@cloudscape-design/components/badge';
import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import type { RouteChromeProps, ServiceRoute } from '../types';
import { useAccountRecommendations } from './operations/operations-queries';
import { rdsPaths } from './rds-paths';

const ACTIVE_STATUS = 'active';

function withRecommendationCount(
  items: readonly SideNavigationProps.Item[],
  count: number,
): SideNavigationProps.Item[] {
  return items.map((item) =>
    item.type === 'link' && item.href === rdsPaths.recommendations
      ? { ...item, info: <Badge>{count}</Badge> }
      : item,
  );
}

/** The side navigation with the number of active recommendations, as the console shows it. */
export function RdsSideNavigation({
  defaultItems,
  render,
}: RouteChromeProps<SideNavigationProps.Item>) {
  const { pathname } = useLocation();
  const { data, refetch } = useAccountRecommendations();

  // The navigation stays mounted from page to page, but a database can change on any of them
  useEffect(() => {
    void refetch();
  }, [pathname, refetch]);

  if (!data) return render(defaultItems);
  const active = data.filter((recommendation) => recommendation.status === ACTIVE_STATUS);
  return render(withRecommendationCount(defaultItems, active.length));
}

export function withRecommendationBadge(routes: readonly ServiceRoute[]): ServiceRoute[] {
  return routes.map((route) => ({ ...route, sideNavigation: RdsSideNavigation }));
}
