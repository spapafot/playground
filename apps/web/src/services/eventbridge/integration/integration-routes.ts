import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { eventbridgePaths } from '../eventbridge-paths';

const ApiDestinationsPage = lazy(async () => ({
  default: (await import('./ApiDestinationsPage')).ApiDestinationsPage,
}));
const CreateApiDestinationPage = lazy(async () => ({
  default: (await import('./CreateApiDestinationPage')).CreateApiDestinationPage,
}));
const ApiDestinationPage = lazy(async () => ({
  default: (await import('./ApiDestinationPage')).ApiDestinationPage,
}));
const EditApiDestinationPage = lazy(async () => ({
  default: (await import('./EditApiDestinationPage')).EditApiDestinationPage,
}));
const ConnectionsPage = lazy(async () => ({
  default: (await import('./ConnectionsPage')).ConnectionsPage,
}));
const CreateConnectionPage = lazy(async () => ({
  default: (await import('./CreateConnectionPage')).CreateConnectionPage,
}));
const ConnectionPage = lazy(async () => ({
  default: (await import('./ConnectionPage')).ConnectionPage,
}));
const EditConnectionPage = lazy(async () => ({
  default: (await import('./EditConnectionPage')).EditConnectionPage,
}));

const API_DESTINATIONS_BREADCRUMB: Breadcrumb = {
  text: 'API destinations',
  href: eventbridgePaths.apiDestinations,
};
const CONNECTIONS_BREADCRUMB: Breadcrumb = {
  text: 'Connections',
  href: eventbridgePaths.connections,
};

function apiDestinationBreadcrumbs({ name = '' }: RouteParams): Breadcrumb[] {
  return [API_DESTINATIONS_BREADCRUMB, { text: name, href: eventbridgePaths.apiDestination(name) }];
}

function connectionBreadcrumbs({ name = '' }: RouteParams): Breadcrumb[] {
  return [CONNECTIONS_BREADCRUMB, { text: name, href: eventbridgePaths.connection(name) }];
}

// The fixed paths come before the :name patterns that would also match them
export const integrationRoutes: ServiceRoute[] = [
  {
    path: eventbridgePaths.apiDestinations,
    component: ApiDestinationsPage,
    pageTitle: () => 'API destinations',
    breadcrumbs: () => [API_DESTINATIONS_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createApiDestination,
    component: CreateApiDestinationPage,
    pageTitle: () => 'Create API destination',
    breadcrumbs: () => [
      API_DESTINATIONS_BREADCRUMB,
      { text: 'Create API destination', href: eventbridgePaths.createApiDestination },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.apiDestinationPattern,
    component: ApiDestinationPage,
    pageTitle: () => 'API destination details',
    breadcrumbs: apiDestinationBreadcrumbs,
  },
  {
    path: eventbridgePaths.editApiDestinationPattern,
    component: EditApiDestinationPage,
    pageTitle: () => 'Edit API destination',
    breadcrumbs: (params) => [
      ...apiDestinationBreadcrumbs(params),
      { text: 'Edit', href: eventbridgePaths.editApiDestination(params.name ?? '') },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.connections,
    component: ConnectionsPage,
    pageTitle: () => 'Connections',
    breadcrumbs: () => [CONNECTIONS_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createConnection,
    component: CreateConnectionPage,
    pageTitle: () => 'Create connection',
    breadcrumbs: () => [
      CONNECTIONS_BREADCRUMB,
      { text: 'Create connection', href: eventbridgePaths.createConnection },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.connectionPattern,
    component: ConnectionPage,
    pageTitle: () => 'Connection details',
    breadcrumbs: connectionBreadcrumbs,
  },
  {
    path: eventbridgePaths.editConnectionPattern,
    component: EditConnectionPage,
    pageTitle: () => 'Edit connection',
    breadcrumbs: (params) => [
      ...connectionBreadcrumbs(params),
      { text: 'Edit', href: eventbridgePaths.editConnection(params.name ?? '') },
    ],
    closesNavigation: true,
  },
];
