import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { customerGatewayPaths } from '../vpc-paths';

const CustomerGatewayListPage = lazy(async () => ({
  default: (await import('./CustomerGatewayListPage')).CustomerGatewayListPage,
}));
const CustomerGatewayDetailPage = lazy(async () => ({
  default: (await import('./CustomerGatewayDetailPage')).CustomerGatewayDetailPage,
}));
const CreateCustomerGatewayPage = lazy(async () => ({
  default: (await import('./CreateCustomerGatewayPage')).CreateCustomerGatewayPage,
}));

export const customerGatewaysRoutes = resourceRoutes({
  paths: customerGatewayPaths,
  listTitle: 'Customer gateways',
  resourceType: 'customer gateway',
  list: CustomerGatewayListPage,
  details: CustomerGatewayDetailPage,
  create: CreateCustomerGatewayPage,
});
