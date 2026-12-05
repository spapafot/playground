import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { vpcPaths } from '../vpc-paths';

const InternetGatewayListPage = lazy(async () => ({
  default: (await import('./InternetGatewayListPage')).InternetGatewayListPage,
}));
const CreateInternetGatewayPage = lazy(async () => ({
  default: (await import('./CreateInternetGatewayPage')).CreateInternetGatewayPage,
}));
const InternetGatewayDetailPage = lazy(async () => ({
  default: (await import('./InternetGatewayDetailPage')).InternetGatewayDetailPage,
}));
const AttachInternetGatewayPage = lazy(async () => ({
  default: (await import('./AttachInternetGatewayPage')).AttachInternetGatewayPage,
}));

const INTERNET_GATEWAYS_BREADCRUMB: Breadcrumb = {
  text: 'Internet gateways',
  href: vpcPaths.internetGateways,
};

function internetGatewayIdOf(params: RouteParams): string {
  return params.internetGatewayId ?? '';
}

function internetGatewayCrumb(params: RouteParams): Breadcrumb {
  return {
    text: internetGatewayIdOf(params),
    href: vpcPaths.internetGateway(internetGatewayIdOf(params)),
  };
}

// Static segments such as "create" come before the routes with a parameter.
export const internetGatewaysRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.internetGateways,
    component: InternetGatewayListPage,
    pageTitle: () => 'Internet gateways',
    breadcrumbs: () => [INTERNET_GATEWAYS_BREADCRUMB],
  },
  {
    path: vpcPaths.createInternetGatewayPattern,
    component: CreateInternetGatewayPage,
    pageTitle: () => 'Create internet gateway',
    breadcrumbs: () => [
      INTERNET_GATEWAYS_BREADCRUMB,
      { text: 'Create internet gateway', href: vpcPaths.createInternetGateway },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.internetGatewayPattern,
    component: InternetGatewayDetailPage,
    pageTitle: () => 'Internet gateway details',
    breadcrumbs: (params) => [INTERNET_GATEWAYS_BREADCRUMB, internetGatewayCrumb(params)],
  },
  {
    path: vpcPaths.attachInternetGatewayPattern,
    component: AttachInternetGatewayPage,
    pageTitle: () => 'Attach to VPC',
    breadcrumbs: (params) => [
      INTERNET_GATEWAYS_BREADCRUMB,
      internetGatewayCrumb(params),
      {
        text: 'Attach to VPC',
        href: vpcPaths.attachInternetGateway(internetGatewayIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
];
