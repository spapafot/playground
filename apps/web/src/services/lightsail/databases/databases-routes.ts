import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb, name } from '../lightsail-route-helpers';

const DatabasesPage = lazy(async () => ({
  default: (await import('./DatabasesPage')).DatabasesPage,
}));
const CreateDatabasePage = lazy(async () => ({
  default: (await import('./CreateDatabasePage')).CreateDatabasePage,
}));
const DatabasePage = lazy(async () => ({
  default: (await import('./DatabasePage')).DatabasePage,
}));

const DATABASES = crumb('Databases', lightsailPaths.databases);

/** Databases, the create form and the database page. Static segments ("create") before ":name". */
export const databasesRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.databases,
    component: DatabasesPage,
    pageTitle: () => 'Databases',
    breadcrumbs: () => [DATABASES],
  },
  {
    path: lightsailPaths.createDatabase,
    component: CreateDatabasePage,
    pageTitle: () => 'Create a database',
    breadcrumbs: () => [DATABASES, crumb('Create a database', lightsailPaths.createDatabase)],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.databasePattern,
    component: DatabasePage,
    pageTitle: (params) => `${name(params)} | Databases`,
    breadcrumbs: (params) => [
      DATABASES,
      crumb(name(params), lightsailPaths.database(name(params))),
    ],
  },
];
