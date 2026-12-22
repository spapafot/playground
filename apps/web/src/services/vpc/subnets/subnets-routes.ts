import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { vpcPaths } from '../vpc-paths';

const SubnetListPage = lazy(async () => ({
  default: (await import('./SubnetListPage')).SubnetListPage,
}));
const CreateSubnetPage = lazy(async () => ({
  default: (await import('./CreateSubnetPage')).CreateSubnetPage,
}));
const SubnetDetailPage = lazy(async () => ({
  default: (await import('./SubnetDetailPage')).SubnetDetailPage,
}));
const EditSubnetSettingsPage = lazy(async () => ({
  default: (await import('./EditSubnetSettingsPage')).EditSubnetSettingsPage,
}));
const EditSubnetRouteTablePage = lazy(async () => ({
  default: (await import('./EditSubnetRouteTablePage')).EditSubnetRouteTablePage,
}));

const EditSubnetNetworkAclPage = lazy(async () => ({
  default: (await import('./EditSubnetNetworkAclPage')).EditSubnetNetworkAclPage,
}));
const EditSubnetIpv6CidrsPage = lazy(async () => ({
  default: (await import('./EditSubnetIpv6CidrsPage')).EditSubnetIpv6CidrsPage,
}));
const EditCidrReservationsPage = lazy(async () => ({
  default: (await import('./EditCidrReservationsPage')).EditCidrReservationsPage,
}));

const SUBNETS_BREADCRUMB: Breadcrumb = { text: 'Subnets', href: vpcPaths.subnets };

function subnetIdOf(params: RouteParams): string {
  return params.subnetId ?? '';
}

function subnetCrumb(params: RouteParams): Breadcrumb {
  return { text: subnetIdOf(params), href: vpcPaths.subnet(subnetIdOf(params)) };
}

// Static segments such as "create" come before the routes with a parameter.
export const subnetsRoutes: ServiceRoute[] = [
  {
    path: vpcPaths.subnets,
    component: SubnetListPage,
    pageTitle: () => 'Subnets',
    breadcrumbs: () => [SUBNETS_BREADCRUMB],
  },
  {
    path: vpcPaths.createSubnetPattern,
    component: CreateSubnetPage,
    pageTitle: () => 'Create subnet',
    breadcrumbs: () => [
      SUBNETS_BREADCRUMB,
      { text: 'Create subnet', href: vpcPaths.createSubnetPattern },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.subnetPattern,
    component: SubnetDetailPage,
    pageTitle: () => 'Subnet details',
    breadcrumbs: (params) => [SUBNETS_BREADCRUMB, subnetCrumb(params)],
  },
  {
    path: vpcPaths.editSubnetSettingsPattern,
    component: EditSubnetSettingsPage,
    pageTitle: () => 'Edit subnet settings',
    breadcrumbs: (params) => [
      SUBNETS_BREADCRUMB,
      subnetCrumb(params),
      { text: 'Edit subnet settings', href: vpcPaths.editSubnetSettings(subnetIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editSubnetRouteTablePattern,
    component: EditSubnetRouteTablePage,
    pageTitle: () => 'Edit route table association',
    breadcrumbs: (params) => [
      SUBNETS_BREADCRUMB,
      subnetCrumb(params),
      {
        text: 'Edit route table association',
        href: vpcPaths.editSubnetRouteTable(subnetIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editSubnetNetworkAclPattern,
    component: EditSubnetNetworkAclPage,
    pageTitle: () => 'Edit network ACL association',
    breadcrumbs: (params) => [
      SUBNETS_BREADCRUMB,
      subnetCrumb(params),
      {
        text: 'Edit network ACL association',
        href: vpcPaths.editSubnetNetworkAcl(subnetIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editSubnetIpv6CidrsPattern,
    component: EditSubnetIpv6CidrsPage,
    pageTitle: () => 'Edit IPv6 CIDRs',
    breadcrumbs: (params) => [
      SUBNETS_BREADCRUMB,
      subnetCrumb(params),
      { text: 'Edit IPv6 CIDRs', href: vpcPaths.editSubnetIpv6Cidrs(subnetIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vpcPaths.editCidrReservationsPattern,
    component: EditCidrReservationsPage,
    pageTitle: () => 'Edit CIDR reservations',
    breadcrumbs: (params) => [
      SUBNETS_BREADCRUMB,
      subnetCrumb(params),
      { text: 'Edit CIDR reservations', href: vpcPaths.editCidrReservations(subnetIdOf(params)) },
    ],
    closesNavigation: true,
  },
];
