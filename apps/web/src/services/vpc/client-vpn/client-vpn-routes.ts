import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { clientVpnEndpointPaths } from '../vpc-paths';
import { MODIFY_SEGMENT, MODIFY_TITLE } from './client-vpn-pages';

const ClientVpnEndpointListPage = lazy(async () => ({
  default: (await import('./ClientVpnEndpointListPage')).ClientVpnEndpointListPage,
}));
const ClientVpnEndpointDetailPage = lazy(async () => ({
  default: (await import('./ClientVpnEndpointDetailPage')).ClientVpnEndpointDetailPage,
}));
const CreateClientVpnEndpointPage = lazy(async () => ({
  default: (await import('./CreateClientVpnEndpointPage')).CreateClientVpnEndpointPage,
}));
const ModifyClientVpnEndpointPage = lazy(async () => ({
  default: (await import('./ModifyClientVpnEndpointPage')).ModifyClientVpnEndpointPage,
}));

export const clientVpnRoutes = resourceRoutes({
  paths: clientVpnEndpointPaths,
  listTitle: 'Client VPN endpoints',
  resourceType: 'Client VPN endpoint',
  list: ClientVpnEndpointListPage,
  details: ClientVpnEndpointDetailPage,
  create: CreateClientVpnEndpointPage,
  subpages: [
    { segment: MODIFY_SEGMENT, title: MODIFY_TITLE, component: ModifyClientVpnEndpointPage },
  ],
});
