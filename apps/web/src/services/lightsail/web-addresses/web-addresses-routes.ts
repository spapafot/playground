import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb } from '../lightsail-route-helpers';

const WebAddressesPage = lazy(async () => ({
  default: (await import('./WebAddressesPage')).WebAddressesPage,
}));

const TITLE = 'Lightsail web addresses';

export const webAddressesRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.webAddresses,
    component: WebAddressesPage,
    pageTitle: () => TITLE,
    breadcrumbs: () => [crumb(TITLE, lightsailPaths.webAddresses)],
  },
];
