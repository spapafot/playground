import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const DeploymentsPage = lazy(async () => ({
  default: (await import('./DeploymentsPage')).DeploymentsPage,
}));

function appId(params: RouteParams): string {
  return params.appId ?? '';
}

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const deploymentsRoutes: ServiceRoute[] = [
  {
    path: '/amplify/apps/:appId/branches/:branch/deployments',
    component: DeploymentsPage,
    pageTitle: () => 'Deployments',
    breadcrumbs: (params) => [
      { text: 'Deployments', href: amplifyPaths.deployments(appId(params), params.branch ?? '') },
    ],
  },
];
