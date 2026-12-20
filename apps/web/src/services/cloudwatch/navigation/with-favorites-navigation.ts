import type { ServiceRoute } from '../../types';
import { CloudWatchSideNavigation } from './CloudWatchSideNavigation';

/** Gives every route without a side nav of its own the one with "Favorites and recents". */
export function withFavoritesNavigation(routes: readonly ServiceRoute[]): ServiceRoute[] {
  return routes.map((route) =>
    route.sideNavigation ? route : { ...route, sideNavigation: CloudWatchSideNavigation },
  );
}
