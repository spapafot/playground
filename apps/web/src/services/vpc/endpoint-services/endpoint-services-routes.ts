import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { endpointServicePaths } from '../vpc-paths';
import { LOAD_BALANCERS_SEGMENT, LOAD_BALANCERS_TITLE } from './endpoint-service-pages';

const EndpointServiceListPage = lazy(async () => ({
  default: (await import('./EndpointServiceListPage')).EndpointServiceListPage,
}));
const EndpointServiceDetailPage = lazy(async () => ({
  default: (await import('./EndpointServiceDetailPage')).EndpointServiceDetailPage,
}));
const CreateEndpointServicePage = lazy(async () => ({
  default: (await import('./CreateEndpointServicePage')).CreateEndpointServicePage,
}));
const ManageLoadBalancersPage = lazy(async () => ({
  default: (await import('./ManageLoadBalancersPage')).ManageLoadBalancersPage,
}));

export const endpointServicesRoutes = resourceRoutes({
  paths: endpointServicePaths,
  listTitle: 'Endpoint services',
  resourceType: 'endpoint service',
  list: EndpointServiceListPage,
  details: EndpointServiceDetailPage,
  create: CreateEndpointServicePage,
  subpages: [
    {
      segment: LOAD_BALANCERS_SEGMENT,
      title: LOAD_BALANCERS_TITLE,
      component: ManageLoadBalancersPage,
    },
  ],
});
