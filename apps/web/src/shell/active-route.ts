import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { matchPath } from 'react-router-dom';

import { serviceRegistry } from '../services/registry';
import type { RouteParams, ServiceDefinition, ServiceRoute } from '../services/types';

export interface ActiveRoute {
  service: ServiceDefinition;
  route: ServiceRoute;
  params: RouteParams;
}

function decodeParam(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * matchPath leaves params encoded when given a raw pathname, unlike useParams in the pages,
 * so values such as ARNs are decoded here to keep titles and breadcrumbs readable.
 */
function decodeParams(params: RouteParams): RouteParams {
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => [name, decodeParam(value)]),
  );
}

/** Finds the registry route for a URL path, so the shell can derive breadcrumbs and titles. */
export function findActiveRoute(pathname: string): ActiveRoute | null {
  for (const service of serviceRegistry) {
    for (const route of service.routes) {
      const match = matchPath({ path: route.path, end: true }, pathname);
      if (match) {
        return { service, route, params: decodeParams(match.params) };
      }
    }
  }
  return null;
}

function collectLinkHrefs(items: ReadonlyArray<SideNavigationProps.Item>): string[] {
  return items.flatMap((item) => [
    ...('href' in item ? [item.href] : []),
    ...('items' in item ? collectLinkHrefs(item.items) : []),
  ]);
}

/** Picks the navigation link to highlight, so detail pages keep their list link active. */
export function findActiveNavigationHref(
  navItems: ReadonlyArray<SideNavigationProps.Item>,
  pathname: string,
): string | undefined {
  return collectLinkHrefs(navItems)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((first, second) => second.length - first.length)[0];
}
