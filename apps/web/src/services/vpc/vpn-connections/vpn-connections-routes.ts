import { lazy } from 'react';

import { resourceRoutes } from '../resource-routes';
import { vpnConnectionPaths } from '../vpc-paths';
import {
  OPTIONS_SEGMENT,
  OPTIONS_TITLE,
  STATIC_ROUTES_SEGMENT,
  STATIC_ROUTES_TITLE,
  TUNNEL_OPTIONS_SEGMENT,
  TUNNEL_OPTIONS_TITLE,
} from './vpn-connection-pages';

const VpnConnectionListPage = lazy(async () => ({
  default: (await import('./VpnConnectionListPage')).VpnConnectionListPage,
}));
const VpnConnectionDetailPage = lazy(async () => ({
  default: (await import('./VpnConnectionDetailPage')).VpnConnectionDetailPage,
}));
const CreateVpnConnectionPage = lazy(async () => ({
  default: (await import('./CreateVpnConnectionPage')).CreateVpnConnectionPage,
}));
const EditStaticRoutesPage = lazy(async () => ({
  default: (await import('./EditStaticRoutesPage')).EditStaticRoutesPage,
}));
const ModifyVpnConnectionOptionsPage = lazy(async () => ({
  default: (await import('./ModifyVpnConnectionOptionsPage')).ModifyVpnConnectionOptionsPage,
}));
const ModifyVpnTunnelOptionsPage = lazy(async () => ({
  default: (await import('./ModifyVpnTunnelOptionsPage')).ModifyVpnTunnelOptionsPage,
}));

export const vpnConnectionsRoutes = resourceRoutes({
  paths: vpnConnectionPaths,
  listTitle: 'Site-to-Site VPN connections',
  resourceType: 'VPN connection',
  list: VpnConnectionListPage,
  details: VpnConnectionDetailPage,
  create: CreateVpnConnectionPage,
  subpages: [
    {
      segment: STATIC_ROUTES_SEGMENT,
      title: STATIC_ROUTES_TITLE,
      component: EditStaticRoutesPage,
    },
    { segment: OPTIONS_SEGMENT, title: OPTIONS_TITLE, component: ModifyVpnConnectionOptionsPage },
    {
      segment: TUNNEL_OPTIONS_SEGMENT,
      title: TUNNEL_OPTIONS_TITLE,
      component: ModifyVpnTunnelOptionsPage,
    },
  ],
});
