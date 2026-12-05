import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const NetworkInterfaceListPage = lazy(async () => ({
  default: (await import('./NetworkInterfaceListPage')).NetworkInterfaceListPage,
}));
const CreateNetworkInterfacePage = lazy(async () => ({
  default: (await import('./CreateNetworkInterfacePage')).CreateNetworkInterfacePage,
}));
const NetworkInterfaceDetailPage = lazy(async () => ({
  default: (await import('./NetworkInterfaceDetailPage')).NetworkInterfaceDetailPage,
}));

const NETWORK_INTERFACES_BREADCRUMB: Breadcrumb = {
  text: 'Network interfaces',
  href: ec2Paths.networkInterfaces,
};

function networkInterfaceIdOf(params: RouteParams): string {
  return params.networkInterfaceId ?? '';
}

// Static segments such as "create" come before the routes with a parameter.
export const networkInterfacesRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.networkInterfaces,
    component: NetworkInterfaceListPage,
    pageTitle: () => 'Network interfaces',
    breadcrumbs: () => [NETWORK_INTERFACES_BREADCRUMB],
  },
  {
    path: ec2Paths.createNetworkInterface,
    component: CreateNetworkInterfacePage,
    pageTitle: () => 'Create network interface',
    breadcrumbs: () => [
      NETWORK_INTERFACES_BREADCRUMB,
      { text: 'Create network interface', href: ec2Paths.createNetworkInterface },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.networkInterfacePattern,
    component: NetworkInterfaceDetailPage,
    pageTitle: networkInterfaceIdOf,
    breadcrumbs: (params) => [
      NETWORK_INTERFACES_BREADCRUMB,
      {
        text: networkInterfaceIdOf(params),
        href: ec2Paths.networkInterface(networkInterfaceIdOf(params)),
      },
    ],
  },
];
