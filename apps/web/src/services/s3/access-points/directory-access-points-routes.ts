import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { directoryAccessPointPaths } from './access-points-paths';

const DirectoryAccessPointListPage = lazy(async () => ({
  default: (await import('./DirectoryAccessPointListPage')).DirectoryAccessPointListPage,
}));
const CreateDirectoryAccessPointPage = lazy(async () => ({
  default: (await import('./CreateDirectoryAccessPointPage')).CreateDirectoryAccessPointPage,
}));
const DirectoryAccessPointPage = lazy(async () => ({
  default: (await import('./AccessPointPage')).DirectoryAccessPointPage,
}));
const EditDirectoryAccessPointPolicyPage = lazy(async () => ({
  default: (await import('./EditAccessPointPolicyPage')).EditDirectoryAccessPointPolicyPage,
}));
const EditAccessPointScopePage = lazy(async () => ({
  default: (await import('./EditAccessPointScopePage')).EditAccessPointScopePage,
}));

const LIST_BREADCRUMB: Breadcrumb = {
  text: 'Access points for directory buckets',
  href: directoryAccessPointPaths.list,
};

function nameOf(params: RouteParams): string {
  return params.accessPoint ?? '';
}

function detailBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = nameOf(params);
  return [LIST_BREADCRUMB, { text: name, href: directoryAccessPointPaths.detail(name) }];
}

export const directoryAccessPointRoutes: ServiceRoute[] = [
  {
    path: directoryAccessPointPaths.list,
    component: DirectoryAccessPointListPage,
    pageTitle: () => 'Access points for directory buckets',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: directoryAccessPointPaths.create,
    component: CreateDirectoryAccessPointPage,
    pageTitle: () => 'Create access point for directory bucket',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create access point', href: directoryAccessPointPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: directoryAccessPointPaths.detailPattern,
    component: DirectoryAccessPointPage,
    pageTitle: (params) => `${nameOf(params)} - S3 access point for directory bucket`,
    breadcrumbs: detailBreadcrumbs,
  },
  {
    path: directoryAccessPointPaths.editPolicyPattern,
    component: EditDirectoryAccessPointPolicyPage,
    pageTitle: (params) => `Edit access point policy - ${nameOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      {
        text: 'Edit access point policy',
        href: directoryAccessPointPaths.editPolicy(nameOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: directoryAccessPointPaths.editScopePattern,
    component: EditAccessPointScopePage,
    pageTitle: (params) => `Edit access point scope - ${nameOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      {
        text: 'Edit access point scope',
        href: directoryAccessPointPaths.editScope(nameOf(params)),
      },
    ],
    closesNavigation: true,
  },
];
