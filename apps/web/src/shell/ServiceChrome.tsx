import BreadcrumbGroup from '@cloudscape-design/components/breadcrumb-group';
import SideNavigation, {
  type SideNavigationProps,
} from '@cloudscape-design/components/side-navigation';

import type { Breadcrumb } from '../services/types';
import { findActiveNavigationHref, type ActiveRoute } from './active-route';

interface FollowDetail {
  href?: string;
  external?: boolean;
}

type FollowHandler = (event: CustomEvent<FollowDetail>) => void;

interface ServiceSideNavigationProps {
  activeRoute: ActiveRoute;
  pathname: string;
  onFollow: FollowHandler;
}

/**
 * The service's side navigation, or the route's own one (for pages inside one resource). The
 * shell renders it, so the header, active link and link handling stay the same everywhere.
 */
export function ServiceSideNavigation({
  activeRoute,
  pathname,
  onFollow,
}: ServiceSideNavigationProps) {
  const { service, route, params } = activeRoute;
  const ItemsControl = service.navigationItemsControl;
  const render = (items: readonly SideNavigationProps.Item[], activeHref?: string) => (
    <SideNavigation
      header={{ text: service.navigationTitle ?? service.fullName, href: service.homePath }}
      itemsControl={ItemsControl ? <ItemsControl /> : undefined}
      items={items}
      activeHref={activeHref ?? findActiveNavigationHref(items, pathname)}
      onFollow={onFollow}
    />
  );
  const RouteNavigation = route.sideNavigation;
  if (!RouteNavigation) {
    return render(service.navItems);
  }
  return <RouteNavigation params={params} defaultItems={service.navItems} render={render} />;
}

interface ServiceBreadcrumbsProps {
  activeRoute: ActiveRoute;
  searchParams: URLSearchParams;
  onFollow: FollowHandler;
}

/** Breadcrumbs from the service root to the page; a route can replace the crumbs after the root. */
export function ServiceBreadcrumbs({
  activeRoute,
  searchParams,
  onFollow,
}: ServiceBreadcrumbsProps) {
  const { service, route, params } = activeRoute;
  const render = (items: readonly Breadcrumb[]) => (
    <BreadcrumbGroup
      ariaLabel="Breadcrumbs"
      items={[{ text: service.fullName, href: service.homePath }, ...items]}
      onFollow={onFollow}
    />
  );
  const defaultItems = route.breadcrumbs(params, searchParams);
  const RouteBreadcrumbs = route.breadcrumbGroup;
  if (!RouteBreadcrumbs) {
    return render(defaultItems);
  }
  return <RouteBreadcrumbs params={params} defaultItems={defaultItems} render={render} />;
}
