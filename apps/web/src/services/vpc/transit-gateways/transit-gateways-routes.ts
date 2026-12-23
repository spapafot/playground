import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { transitGatewayPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './transit-gateway-pages';

const TransitGatewayListPage = lazy(async () => ({
  default: (await import('./TransitGatewayListPage')).TransitGatewayListPage,
}));
const TransitGatewayDetailPage = lazy(async () => ({
  default: (await import('./TransitGatewayDetailPage')).TransitGatewayDetailPage,
}));
const CreateTransitGatewayPage = lazy(async () => ({
  default: (await import('./CreateTransitGatewayPage')).CreateTransitGatewayPage,
}));
const ModifyTransitGatewayPage = lazy(async () => ({
  default: (await import('./ModifyTransitGatewayPage')).ModifyTransitGatewayPage,
}));

export const transitGatewaysRoutes = resourceRoutes({
  paths: transitGatewayPaths,
  listTitle: 'Transit gateways',
  resourceType: 'transit gateway',
  list: TransitGatewayListPage,
  details: TransitGatewayDetailPage,
  create: CreateTransitGatewayPage,
  subpages: [{ segment: MODIFY_SEGMENT, title: MODIFY_TITLE, component: ModifyTransitGatewayPage }],
});
