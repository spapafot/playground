import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const AllAppsPage = lazy(async () => ({
  default: (await import('./AllAppsPage')).AllAppsPage,
}));

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const allAppsRoutes: ServiceRoute[] = [
  {
    path: '/amplify/apps',
    component: AllAppsPage,
    pageTitle: () => 'All Apps',
    breadcrumbs: () => [{ text: 'All apps', href: amplifyPaths.apps }],
  },
];
