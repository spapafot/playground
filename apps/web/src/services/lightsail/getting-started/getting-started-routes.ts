import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb } from '../lightsail-route-helpers';

const GettingStartedPage = lazy(async () => ({
  default: (await import('./GettingStartedPage')).GettingStartedPage,
}));

/** The Getting started page. Static segments ("create") before ":name". */
export const gettingStartedRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.gettingStarted,
    component: GettingStartedPage,
    pageTitle: () => 'Getting started',
    breadcrumbs: () => [crumb('Getting started', lightsailPaths.gettingStarted)],
  },
];
