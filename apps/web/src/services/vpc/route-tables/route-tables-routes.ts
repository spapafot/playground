import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { vpcPaths } from '../vpc-paths';

const RouteTableListPage = lazy(async () => ({
  default: (await import('./RouteTableListPage')).RouteTableListPage,
}));
const CreateRouteTablePage = lazy(async () => ({
  default: (await import('./CreateRouteTablePage')).CreateRouteTablePage,
}));
const RouteTableDetailPage = lazy(async () => ({
  default: (await import('./RouteTableDetailPage')).RouteTableDetailPage,
}));
const EditRoutesPage = lazy(async () => ({
  default: (await import('./EditRoutesPage')).EditRoutesPage,
}));
const EditSubnetAssociationsPage = lazy(async () => ({
  default: (await import('./EditSubnetAssociationsPage')).EditSubnetAssociationsPage,
}));

const EditRoutePropagationPage = lazy(async () => ({
  default: (await import('./EditRoutePropagationPage')).EditRoutePropagationPage,
}));
const EditEdgeAssociationsPage = lazy(async () => ({
  default: (await import('./EditEdgeAssociationsPage')).EditEdgeAssociationsPage,
}));

const ROUTE_TABLES_BREADCRUMB: Breadcrumb = { text: 'Route tables', href: vpcPaths.routeTables };

function routeTableIdOf(params: RouteParams): string {
  return params.routeTableId ?? '';
}

function routeTableCrumb(params: RouteParams): Breadcrumb {
  return { text: routeTableIdOf(params), href: vpcPaths.routeTable(routeTableIdOf(params)) };
}

// Static segments such as "create" come before the routes with a parameter.
export const routeTablesRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.routeTables,
    component: RouteTableListPage,
    pageTitle: () => 'Route tables',
    breadcrumbs: () => [ROUTE_TABLES_BREADCRUMB],
  },
  {
    path: vpcPaths.createRouteTablePattern,
    component: CreateRouteTablePage,
    pageTitle: () => 'Create route table',
    breadcrumbs: () => [
      ROUTE_TABLES_BREADCRUMB,
      { text: 'Create route table', href: vpcPaths.createRouteTablePattern },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.routeTablePattern,
    component: RouteTableDetailPage,
    pageTitle: () => 'Route table details',
    breadcrumbs: (params) => [ROUTE_TABLES_BREADCRUMB, routeTableCrumb(params)],
  },
  {
    path: vpcPaths.editRoutesPattern,
    component: EditRoutesPage,
    pageTitle: () => 'Edit routes',
    breadcrumbs: (params) => [
      ROUTE_TABLES_BREADCRUMB,
      routeTableCrumb(params),
      { text: 'Edit routes', href: vpcPaths.editRoutes(routeTableIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editSubnetAssociationsPattern,
    component: EditSubnetAssociationsPage,
    pageTitle: () => 'Edit subnet associations',
    breadcrumbs: (params) => [
      ROUTE_TABLES_BREADCRUMB,
      routeTableCrumb(params),
      {
        text: 'Edit subnet associations',
        href: vpcPaths.editSubnetAssociations(routeTableIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editEdgeAssociationsPattern,
    component: EditEdgeAssociationsPage,
    pageTitle: () => 'Edit edge associations',
    breadcrumbs: (params) => [
      ROUTE_TABLES_BREADCRUMB,
      routeTableCrumb(params),
      {
        text: 'Edit edge associations',
        href: vpcPaths.editEdgeAssociations(routeTableIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editRoutePropagationPattern,
    component: EditRoutePropagationPage,
    pageTitle: () => 'Edit route propagation',
    breadcrumbs: (params) => [
      ROUTE_TABLES_BREADCRUMB,
      routeTableCrumb(params),
      {
        text: 'Edit route propagation',
        href: vpcPaths.editRoutePropagation(routeTableIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
];
