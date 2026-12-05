import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const TrustStoreListPage = lazy(async () => ({
  default: (await import('./TrustStoreListPage')).TrustStoreListPage,
}));
const CreateTrustStorePage = lazy(async () => ({
  default: (await import('./CreateTrustStorePage')).CreateTrustStorePage,
}));
const TrustStoreDetailPage = lazy(async () => ({
  default: (await import('./TrustStoreDetailPage')).TrustStoreDetailPage,
}));

const TRUST_STORES_BREADCRUMB: Breadcrumb = { text: 'Trust stores', href: ec2Paths.trustStores };

function trustStoreNameOf(params: RouteParams): string {
  return params.trustStoreName ?? '';
}

// Static segments such as "create" come before the routes with a parameter.
export const trustStoresRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.trustStores,
    component: TrustStoreListPage,
    pageTitle: () => 'Trust stores',
    breadcrumbs: () => [TRUST_STORES_BREADCRUMB],
  },
  {
    path: ec2Paths.createTrustStore,
    component: CreateTrustStorePage,
    pageTitle: () => 'Create trust store',
    breadcrumbs: () => [
      TRUST_STORES_BREADCRUMB,
      { text: 'Create trust store', href: ec2Paths.createTrustStore },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.trustStorePattern,
    component: TrustStoreDetailPage,
    pageTitle: trustStoreNameOf,
    breadcrumbs: (params) => [
      TRUST_STORES_BREADCRUMB,
      { text: trustStoreNameOf(params), href: ec2Paths.trustStore(trustStoreNameOf(params)) },
    ],
  },
];
