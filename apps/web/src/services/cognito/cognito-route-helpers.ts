import type { ComponentType } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import { cognitoPaths, type PoolSection } from './cognito-paths';
import { withPoolGate } from './pool/PoolGate';
import { PoolBreadcrumbs, PoolNavigation } from './pool/PoolNavigation';

export const USER_POOLS_BREADCRUMB: Breadcrumb = {
  text: 'User pools',
  href: cognitoPaths.userPools,
};

/** Every page inside a pool shows the pool's own side navigation and its name in the crumbs. */
export const POOL_CHROME = {
  sideNavigation: PoolNavigation,
  breadcrumbGroup: PoolBreadcrumbs,
} satisfies Partial<ServiceRoute>;

export function routePoolId(params: RouteParams): string {
  return params.poolId ?? '';
}

/** "User pools" > <pool> (the id until PoolBreadcrumbs swaps in the name) > <page>. */
export function poolSectionBreadcrumbs(
  params: RouteParams,
  pageText: string,
  section: PoolSection,
): Breadcrumb[] {
  const poolId = routePoolId(params);
  return [
    USER_POOLS_BREADCRUMB,
    { text: poolId, href: cognitoPaths.section(poolId, 'overview') },
    { text: pageText, href: cognitoPaths.section(poolId, section) },
  ];
}

/**
 * The route of one side navigation page, for example the users list. Every pool page is gated,
 * so a missing pool shows one "User pool not found" state (see PoolGate).
 */
export function poolSectionRoute(
  section: PoolSection,
  pageText: string,
  component: ComponentType,
): ServiceRoute {
  return {
    path: cognitoPaths.sectionPattern(section),
    component: withPoolGate(component),
    pageTitle: (params) => `${pageText} | ${routePoolId(params)}`,
    breadcrumbs: (params) => poolSectionBreadcrumbs(params, pageText, section),
    ...POOL_CHROME,
  };
}

/**
 * A page below a section page (create, details, edit). `crumbs` follow the section's crumb;
 * form pages pass closesNavigation, as the console opens them with the side navigation closed.
 */
export function poolSubRoute(options: {
  path: string;
  section: PoolSection;
  sectionText: string;
  component: ComponentType;
  pageTitle: (params: RouteParams) => string;
  crumbs: (params: RouteParams) => Breadcrumb[];
  closesNavigation?: boolean;
  /** Replaces PoolBreadcrumbs, for crumbs that need more loaded names than the pool's. */
  breadcrumbGroup?: ServiceRoute['breadcrumbGroup'];
}): ServiceRoute {
  return {
    path: options.path,
    component: withPoolGate(options.component),
    pageTitle: (params) => `${options.pageTitle(params)} | ${routePoolId(params)}`,
    breadcrumbs: (params) => [
      ...poolSectionBreadcrumbs(params, options.sectionText, options.section),
      ...options.crumbs(params),
    ],
    ...(options.closesNavigation ? { closesNavigation: true } : {}),
    ...POOL_CHROME,
    ...(options.breadcrumbGroup ? { breadcrumbGroup: options.breadcrumbGroup } : {}),
  };
}
