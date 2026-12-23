import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { endpointPaths } from '../vpc-paths';
import {
  MANAGE_POLICY,
  MANAGE_ROUTE_TABLES,
  MANAGE_SECURITY_GROUPS,
  MANAGE_SUBNETS,
} from './endpoint-pages';

const EndpointListPage = lazy(async () => ({
  default: (await import('./EndpointListPage')).EndpointListPage,
}));
const EndpointDetailPage = lazy(async () => ({
  default: (await import('./EndpointDetailPage')).EndpointDetailPage,
}));
const CreateEndpointPage = lazy(async () => ({
  default: (await import('./CreateEndpointPage')).CreateEndpointPage,
}));
const ManageRouteTablesPage = lazy(async () => ({
  default: (await import('./ManageRouteTablesPage')).ManageRouteTablesPage,
}));
const ManageSubnetsPage = lazy(async () => ({
  default: (await import('./ManageSubnetsPage')).ManageSubnetsPage,
}));
const ManageSecurityGroupsPage = lazy(async () => ({
  default: (await import('./ManageSecurityGroupsPage')).ManageSecurityGroupsPage,
}));
const ManagePolicyPage = lazy(async () => ({
  default: (await import('./ManagePolicyPage')).ManagePolicyPage,
}));

export const endpointsRoutes = resourceRoutes({
  paths: endpointPaths,
  listTitle: 'Endpoints',
  resourceType: 'endpoint',
  list: EndpointListPage,
  details: EndpointDetailPage,
  create: CreateEndpointPage,
  subpages: [
    { ...MANAGE_ROUTE_TABLES, component: ManageRouteTablesPage },
    { ...MANAGE_SUBNETS, component: ManageSubnetsPage },
    { ...MANAGE_SECURITY_GROUPS, component: ManageSecurityGroupsPage },
    { ...MANAGE_POLICY, component: ManagePolicyPage },
  ],
});
