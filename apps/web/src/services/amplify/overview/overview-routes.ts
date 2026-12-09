import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const AppRedirect = lazy(async () => ({
  default: (await import('./AppRedirect')).AppRedirect,
}));
const OverviewPage = lazy(async () => ({
  default: (await import('./OverviewPage')).OverviewPage,
}));

function appId(params: RouteParams): string {
  return params.appId ?? '';
}

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const overviewRoutes: ServiceRoute[] = [
  {
    path: '/amplify/apps/:appId',
    component: AppRedirect,
    pageTitle: () => 'App Overview',
    breadcrumbs: (params) => [{ text: 'Overview', href: amplifyPaths.overview(appId(params)) }],
  },
  {
    path: '/amplify/apps/:appId/overview',
    component: OverviewPage,
    pageTitle: () => 'App Overview',
    breadcrumbs: (params) => [{ text: 'Overview', href: amplifyPaths.overview(appId(params)) }],
  },
];
