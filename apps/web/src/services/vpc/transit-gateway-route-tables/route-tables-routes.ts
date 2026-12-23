import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { transitGatewayRouteTablePaths } from '../vpc-paths';

const TransitGatewayRouteTableListPage = lazy(async () => ({
  default: (await import('./TransitGatewayRouteTableListPage')).TransitGatewayRouteTableListPage,
}));
const TransitGatewayRouteTableDetailPage = lazy(async () => ({
  default: (await import('./TransitGatewayRouteTableDetailPage'))
    .TransitGatewayRouteTableDetailPage,
}));
const CreateTransitGatewayRouteTablePage = lazy(async () => ({
  default: (await import('./CreateTransitGatewayRouteTablePage'))
    .CreateTransitGatewayRouteTablePage,
}));

export const transitGatewayRouteTablesRoutes = resourceRoutes({
  paths: transitGatewayRouteTablePaths,
  listTitle: 'Transit gateway route tables',
  resourceType: 'transit gateway route table',
  list: TransitGatewayRouteTableListPage,
  details: TransitGatewayRouteTableDetailPage,
  create: CreateTransitGatewayRouteTablePage,
});
