import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { dedicatedHostPaths } from './dedicated-hosts-paths';

const DedicatedHostListPage = lazy(async () => ({
  default: (await import('./DedicatedHostListPage')).DedicatedHostListPage,
}));
const DedicatedHostDetailPage = lazy(async () => ({
  default: (await import('./DedicatedHostDetailPage')).DedicatedHostDetailPage,
}));
const AllocateDedicatedHostPage = lazy(async () => ({
  default: (await import('./AllocateDedicatedHostPage')).AllocateDedicatedHostPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Dedicated Hosts', href: dedicatedHostPaths.list };

// "allocate" comes before the route with a parameter.
export const dedicatedHostsRoutes: ServiceRoute[] = [
  {
    path: dedicatedHostPaths.list,
    component: DedicatedHostListPage,
    pageTitle: () => 'Dedicated Hosts',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: dedicatedHostPaths.allocate,
    component: AllocateDedicatedHostPage,
    pageTitle: () => 'Allocate Dedicated Host',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Allocate Dedicated Host', href: dedicatedHostPaths.allocate },
    ],
    closesNavigation: true,
  },
  {
    path: dedicatedHostPaths.detailPattern,
    component: DedicatedHostDetailPage,
    pageTitle: ({ hostId }) => hostId ?? 'Dedicated Host',
    breadcrumbs: ({ hostId = '' }) => [
      LIST_BREADCRUMB,
      { text: hostId, href: dedicatedHostPaths.detail(hostId) },
    ],
  },
];
