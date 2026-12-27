import BreadcrumbGroup from '@cloudscape-design/components/breadcrumb-group';
import SideNavigation, {
  type SideNavigationProps,
} from '@cloudscape-design/components/side-navigation';
import { useEffect } from 'react';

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

const TITLE_SEPARATOR = ' | ';

/**
 * The page title with the loaded names. A route builds its title and its default crumbs from the
 * address, which often holds only an ID; the loaded crumb at the same place has the name.
 */
function withLoadedNames(
  pageTitle: string,
  defaultItems: readonly Breadcrumb[],
  items: readonly Breadcrumb[],
): string {
  if (items.length !== defaultItems.length) return pageTitle;
  const renamed = defaultItems.flatMap(({ text: id }, index) => {
    const name = items[index]?.text;
    return id && name && name !== id ? [{ id, name }] : [];
  });
  return pageTitle
    .split(TITLE_SEPARATOR)
    .map((segment) => {
      // "<id>" or "Edit <id>"
      const crumb = renamed.find(({ id }) => segment === id || segment.endsWith(` ${id}`));
      return crumb ? segment.slice(0, -crumb.id.length) + crumb.name : segment;
    })
    .join(TITLE_SEPARATOR);
}

type PageTitleHandler = (pageTitle: string | null) => void;

interface LoadedBreadcrumbsProps {
  items: readonly Breadcrumb[];
  pageTitle: string;
  root: Breadcrumb;
  onFollow: FollowHandler;
  onPageTitleChange: PageTitleHandler;
}

function LoadedBreadcrumbs({
  items,
  pageTitle,
  root,
  onFollow,
  onPageTitleChange,
}: LoadedBreadcrumbsProps) {
  useEffect(() => {
    onPageTitleChange(pageTitle);
    return () => onPageTitleChange(null);
  }, [pageTitle, onPageTitleChange]);

  return <BreadcrumbGroup ariaLabel="Breadcrumbs" items={[root, ...items]} onFollow={onFollow} />;
}

interface ServiceBreadcrumbsProps {
  activeRoute: ActiveRoute;
  searchParams: URLSearchParams;
  onFollow: FollowHandler;
  /** Receives the page title with loaded names in place of IDs, null when the page has none. */
  onPageTitleChange: PageTitleHandler;
}

/** Breadcrumbs from the service root to the page; a route can replace the crumbs after the root. */
export function ServiceBreadcrumbs({
  activeRoute,
  searchParams,
  onFollow,
  onPageTitleChange,
}: ServiceBreadcrumbsProps) {
  const { service, route, params } = activeRoute;
  const root = { text: service.fullName, href: service.homePath };
  const defaultItems = route.breadcrumbs(params, searchParams);
  const RouteBreadcrumbs = route.breadcrumbGroup;
  if (!RouteBreadcrumbs) {
    return (
      <BreadcrumbGroup
        ariaLabel="Breadcrumbs"
        items={[root, ...defaultItems]}
        onFollow={onFollow}
      />
    );
  }
  const pageTitle = route.pageTitle(params, searchParams);
  const render = (items: readonly Breadcrumb[]) => (
    <LoadedBreadcrumbs
      items={items}
      pageTitle={withLoadedNames(pageTitle, defaultItems, items)}
      root={root}
      onFollow={onFollow}
      onPageTitleChange={onPageTitleChange}
    />
  );
  return <RouteBreadcrumbs params={params} defaultItems={defaultItems} render={render} />;
}
