import { lazy } from 'react';

import { rdsPaths } from '../rds-paths';
import { crumb, id } from '../rds-route-helpers';
import type { ServiceRoute } from '../../types';

const DatabasesPage = lazy(async () => ({
  default: (await import('./DatabasesPage')).DatabasesPage,
}));
const InstanceDetailsPage = lazy(async () => ({
  default: (await import('./InstanceDetailsPage')).InstanceDetailsPage,
}));
const ClusterDetailsPage = lazy(async () => ({
  default: (await import('./ClusterDetailsPage')).ClusterDetailsPage,
}));

const DATABASES = crumb('Databases', rdsPaths.databases);

/** The databases area's pages; static segments before params within each list. */
export const databasesRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.databases,
    component: DatabasesPage,
    pageTitle: () => 'Databases',
    breadcrumbs: () => [DATABASES],
  },
  {
    path: rdsPaths.instancePattern,
    component: InstanceDetailsPage,
    pageTitle: (params) => `${id(params)} | Databases`,
    breadcrumbs: (params) => [DATABASES, crumb(id(params), rdsPaths.instance(id(params)))],
  },
  {
    path: rdsPaths.clusterPattern,
    component: ClusterDetailsPage,
    pageTitle: (params) => `${id(params)} | Databases`,
    breadcrumbs: (params) => [DATABASES, crumb(id(params), rdsPaths.cluster(id(params)))],
  },
];
