import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { vpcPaths } from '../vpc-paths';

const VpcListPage = lazy(async () => ({
  default: (await import('./VpcListPage')).VpcListPage,
}));
const VpcDetailPage = lazy(async () => ({
  default: (await import('./VpcDetailPage')).VpcDetailPage,
}));
const EditVpcSettingsPage = lazy(async () => ({
  default: (await import('./EditVpcSettingsPage')).EditVpcSettingsPage,
}));
const EditVpcCidrsPage = lazy(async () => ({
  default: (await import('./EditVpcCidrsPage')).EditVpcCidrsPage,
}));
const AttachVpcInternetGatewayPage = lazy(async () => ({
  default: (await import('./AttachVpcInternetGatewayPage')).AttachVpcInternetGatewayPage,
}));

const AttachVpcVirtualPrivateGatewayPage = lazy(async () => ({
  default: (await import('./AttachVpcVirtualPrivateGatewayPage'))
    .AttachVpcVirtualPrivateGatewayPage,
}));

export const VPCS_BREADCRUMB: Breadcrumb = { text: 'Your VPCs', href: vpcPaths.vpcs };

function vpcIdOf(params: RouteParams): string {
  return params.vpcId ?? '';
}

function vpcCrumb(params: RouteParams): Breadcrumb {
  return { text: vpcIdOf(params), href: vpcPaths.vpc(vpcIdOf(params)) };
}

// The Create VPC routes (create-vpc-routes.ts) are registered before these, so "create" never
// matches :vpcId.
export const vpcsRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.vpcs,
    component: VpcListPage,
    pageTitle: () => 'Your VPCs',
    breadcrumbs: () => [VPCS_BREADCRUMB],
  },
  {
    path: vpcPaths.vpcPattern,
    component: VpcDetailPage,
    pageTitle: () => 'VPC details',
    breadcrumbs: (params) => [VPCS_BREADCRUMB, vpcCrumb(params)],
  },
  {
    path: vpcPaths.editVpcSettingsPattern,
    component: EditVpcSettingsPage,
    pageTitle: () => 'Edit VPC settings',
    breadcrumbs: (params) => [
      VPCS_BREADCRUMB,
      vpcCrumb(params),
      { text: 'Edit VPC settings', href: vpcPaths.editVpcSettings(vpcIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editVpcCidrsPattern,
    component: EditVpcCidrsPage,
    pageTitle: () => 'Edit CIDRs',
    breadcrumbs: (params) => [
      VPCS_BREADCRUMB,
      vpcCrumb(params),
      { text: 'Edit CIDRs', href: vpcPaths.editVpcCidrs(vpcIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.attachVpcInternetGatewayPattern,
    component: AttachVpcInternetGatewayPage,
    pageTitle: () => 'Attach internet gateway',
    breadcrumbs: (params) => [
      VPCS_BREADCRUMB,
      vpcCrumb(params),
      {
        text: 'Attach internet gateway',
        href: vpcPaths.attachVpcInternetGateway(vpcIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.attachVpcVirtualPrivateGatewayPattern,
    component: AttachVpcVirtualPrivateGatewayPage,
    pageTitle: () => 'Attach virtual private gateway',
    breadcrumbs: (params) => [
      VPCS_BREADCRUMB,
      vpcCrumb(params),
      {
        text: 'Attach virtual private gateway',
        href: vpcPaths.attachVpcVirtualPrivateGateway(vpcIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
];
