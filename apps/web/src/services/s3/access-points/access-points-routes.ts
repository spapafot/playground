import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { accessPointPaths } from './access-points-paths';

const AccessPointListPage = lazy(async () => ({
  default: (await import('./AccessPointListPage')).AccessPointListPage,
}));
const CreateAccessPointPage = lazy(async () => ({
  default: (await import('./CreateAccessPointPage')).CreateAccessPointPage,
}));
const AccessPointPage = lazy(async () => ({
  default: (await import('./AccessPointPage')).AccessPointPage,
}));
const EditAccessPointPolicyPage = lazy(async () => ({
  default: (await import('./EditAccessPointPolicyPage')).EditAccessPointPolicyPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Access Points', href: accessPointPaths.list };

function nameOf(params: RouteParams): string {
  return params.accessPoint ?? '';
}

function detailBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = nameOf(params);
  return [LIST_BREADCRUMB, { text: name, href: accessPointPaths.detail(name) }];
}

export const accessPointRoutes: ServiceRoute[] = [
  {
    path: accessPointPaths.list,
    component: AccessPointListPage,
    pageTitle: () => 'Access Points',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: accessPointPaths.create,
    component: CreateAccessPointPage,
    pageTitle: () => 'Create access point',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create access point', href: accessPointPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: accessPointPaths.detailPattern,
    component: AccessPointPage,
    pageTitle: (params) => `${nameOf(params)} - S3 access point`,
    breadcrumbs: detailBreadcrumbs,
  },
  {
    path: accessPointPaths.editPolicyPattern,
    component: EditAccessPointPolicyPage,
    pageTitle: (params) => `Edit access point policy - ${nameOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      { text: 'Edit access point policy', href: accessPointPaths.editPolicy(nameOf(params)) },
    ],
    closesNavigation: true,
  },
];
