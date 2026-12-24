import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { egressOnlyGatewayPaths } from '../vpc-paths';

const EgressOnlyGatewayListPage = lazy(async () => ({
  default: (await import('./EgressOnlyGatewayListPage')).EgressOnlyGatewayListPage,
}));
const EgressOnlyGatewayDetailPage = lazy(async () => ({
  default: (await import('./EgressOnlyGatewayDetailPage')).EgressOnlyGatewayDetailPage,
}));
const CreateEgressOnlyGatewayPage = lazy(async () => ({
  default: (await import('./CreateEgressOnlyGatewayPage')).CreateEgressOnlyGatewayPage,
}));

export const egressOnlyGatewaysRoutes = resourceRoutes({
  paths: egressOnlyGatewayPaths,
  listTitle: 'Egress-only internet gateways',
  resourceType: 'egress-only internet gateway',
  list: EgressOnlyGatewayListPage,
  details: EgressOnlyGatewayDetailPage,
  create: CreateEgressOnlyGatewayPage,
});
