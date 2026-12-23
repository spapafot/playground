import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { virtualPrivateGatewayPaths } from '../vpc-paths';
import { ATTACH_SEGMENT, ATTACH_TITLE } from './virtual-private-gateway-pages';

const VirtualPrivateGatewayListPage = lazy(async () => ({
  default: (await import('./VirtualPrivateGatewayListPage')).VirtualPrivateGatewayListPage,
}));
const VirtualPrivateGatewayDetailPage = lazy(async () => ({
  default: (await import('./VirtualPrivateGatewayDetailPage')).VirtualPrivateGatewayDetailPage,
}));
const CreateVirtualPrivateGatewayPage = lazy(async () => ({
  default: (await import('./CreateVirtualPrivateGatewayPage')).CreateVirtualPrivateGatewayPage,
}));
const AttachVirtualPrivateGatewayPage = lazy(async () => ({
  default: (await import('./AttachVirtualPrivateGatewayPage')).AttachVirtualPrivateGatewayPage,
}));

export const virtualPrivateGatewaysRoutes = resourceRoutes({
  paths: virtualPrivateGatewayPaths,
  listTitle: 'Virtual private gateways',
  resourceType: 'virtual private gateway',
  list: VirtualPrivateGatewayListPage,
  details: VirtualPrivateGatewayDetailPage,
  create: CreateVirtualPrivateGatewayPage,
  subpages: [
    { segment: ATTACH_SEGMENT, title: ATTACH_TITLE, component: AttachVirtualPrivateGatewayPage },
  ],
});
