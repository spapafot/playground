import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';
import { elasticIpPaths } from './elastic-ip-paths';

const ElasticIpListPage = lazy(async () => ({
  default: (await import('./ElasticIpListPage')).ElasticIpListPage,
}));
const AllocateElasticIpPage = lazy(async () => ({
  default: (await import('./AllocateElasticIpPage')).AllocateElasticIpPage,
}));
const ElasticIpDetailPage = lazy(async () => ({
  default: (await import('./ElasticIpDetailPage')).ElasticIpDetailPage,
}));
const AssociateElasticIpPage = lazy(async () => ({
  default: (await import('./AssociateElasticIpPage')).AssociateElasticIpPage,
}));

const ELASTIC_IP_ADDRESSES_BREADCRUMB: Breadcrumb = {
  text: 'Elastic IP addresses',
  href: ec2Paths.elasticIps,
};

function allocationIdOf(params: RouteParams): string {
  return params.allocationId ?? '';
}

// Static segments such as "create" come before the routes with a parameter.
export const elasticIpsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.elasticIps,
    component: ElasticIpListPage,
    pageTitle: () => 'Elastic IP addresses',
    breadcrumbs: () => [ELASTIC_IP_ADDRESSES_BREADCRUMB],
  },
  {
    path: ec2Paths.allocateElasticIp,
    component: AllocateElasticIpPage,
    pageTitle: () => 'Allocate Elastic IP address',
    breadcrumbs: () => [
      ELASTIC_IP_ADDRESSES_BREADCRUMB,
      { text: 'Allocate Elastic IP address', href: ec2Paths.allocateElasticIp },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.elasticIpPattern,
    component: ElasticIpDetailPage,
    pageTitle: allocationIdOf,
    breadcrumbs: (params) => [
      ELASTIC_IP_ADDRESSES_BREADCRUMB,
      { text: allocationIdOf(params), href: ec2Paths.elasticIp(allocationIdOf(params)) },
    ],
  },
  {
    path: elasticIpPaths.associatePattern,
    component: AssociateElasticIpPage,
    pageTitle: () => 'Associate Elastic IP address',
    breadcrumbs: (params) => [
      ELASTIC_IP_ADDRESSES_BREADCRUMB,
      { text: allocationIdOf(params), href: ec2Paths.elasticIp(allocationIdOf(params)) },
      {
        text: 'Associate Elastic IP address',
        href: elasticIpPaths.associate(allocationIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
];
