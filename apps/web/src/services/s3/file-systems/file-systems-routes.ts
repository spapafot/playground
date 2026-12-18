import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { fileSystemPaths } from './file-systems-paths';

const FileSystemListPage = lazy(async () => ({
  default: (await import('./FileSystemListPage')).FileSystemListPage,
}));
const CreateFileSystemPage = lazy(async () => ({
  default: (await import('./CreateFileSystemPage')).CreateFileSystemPage,
}));
const FileSystemPage = lazy(async () => ({
  default: (await import('./FileSystemPage')).FileSystemPage,
}));
const CreateFileSystemAccessPointPage = lazy(async () => ({
  default: (await import('./CreateFileSystemAccessPointPage')).CreateFileSystemAccessPointPage,
}));
const FileSystemAccessPointPage = lazy(async () => ({
  default: (await import('./FileSystemAccessPointPage')).FileSystemAccessPointPage,
}));
const EditFileSystemPolicyPage = lazy(async () => ({
  default: (await import('./EditFileSystemPolicyPage')).EditFileSystemPolicyPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'File systems', href: fileSystemPaths.list };

function idOf(params: RouteParams): string {
  return params.fileSystem ?? '';
}

function detailBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const id = idOf(params);
  return [LIST_BREADCRUMB, { text: id, href: fileSystemPaths.detail(id) }];
}

export const fileSystemRoutes: ServiceRoute[] = [
  {
    path: fileSystemPaths.list,
    component: FileSystemListPage,
    pageTitle: () => 'File systems',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: fileSystemPaths.create,
    component: CreateFileSystemPage,
    pageTitle: () => 'Create file system',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create file system', href: fileSystemPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: fileSystemPaths.detailPattern,
    component: FileSystemPage,
    pageTitle: (params) => `${idOf(params)} - S3 file system`,
    breadcrumbs: detailBreadcrumbs,
  },
  {
    path: fileSystemPaths.createAccessPointPattern,
    component: CreateFileSystemAccessPointPage,
    pageTitle: (params) => `Create access point - ${idOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      { text: 'Create access point', href: fileSystemPaths.createAccessPoint(idOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: fileSystemPaths.accessPointPattern,
    component: FileSystemAccessPointPage,
    pageTitle: (params) => `${params.accessPoint ?? ''} - Access point of ${idOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      {
        text: 'Access points',
        href: fileSystemPaths.tab(idOf(params), 'access-points'),
      },
      {
        text: params.accessPoint ?? '',
        href: fileSystemPaths.accessPoint(idOf(params), params.accessPoint ?? ''),
      },
    ],
  },
  {
    path: fileSystemPaths.editPolicyPattern,
    component: EditFileSystemPolicyPage,
    pageTitle: (params) => `Edit file system policy - ${idOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      { text: 'Edit file system policy', href: fileSystemPaths.editPolicy(idOf(params)) },
    ],
    closesNavigation: true,
  },
];
