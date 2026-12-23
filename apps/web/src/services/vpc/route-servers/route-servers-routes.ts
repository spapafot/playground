import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { routeServerPaths } from '../vpc-paths';
import {
  CREATE_ENDPOINT_SEGMENT,
  CREATE_ENDPOINT_TITLE,
  CREATE_PEER_SEGMENT,
  CREATE_PEER_TITLE,
} from './route-server-pages';

const RouteServerListPage = lazy(async () => ({
  default: (await import('./RouteServerListPage')).RouteServerListPage,
}));
const RouteServerDetailPage = lazy(async () => ({
  default: (await import('./RouteServerDetailPage')).RouteServerDetailPage,
}));
const CreateRouteServerPage = lazy(async () => ({
  default: (await import('./CreateRouteServerPage')).CreateRouteServerPage,
}));
const CreateRouteServerEndpointPage = lazy(async () => ({
  default: (await import('./CreateRouteServerEndpointPage')).CreateRouteServerEndpointPage,
}));
const CreateRouteServerPeerPage = lazy(async () => ({
  default: (await import('./CreateRouteServerPeerPage')).CreateRouteServerPeerPage,
}));

export const routeServersRoutes = resourceRoutes({
  paths: routeServerPaths,
  listTitle: 'Route servers',
  resourceType: 'route server',
  list: RouteServerListPage,
  details: RouteServerDetailPage,
  create: CreateRouteServerPage,
  subpages: [
    {
      segment: CREATE_ENDPOINT_SEGMENT,
      title: CREATE_ENDPOINT_TITLE,
      component: CreateRouteServerEndpointPage,
    },
    {
      segment: CREATE_PEER_SEGMENT,
      title: CREATE_PEER_TITLE,
      component: CreateRouteServerPeerPage,
    },
  ],
});
