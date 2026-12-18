import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { storageLensGroupPaths } from './storage-lens-groups-paths';

const StorageLensGroupsPage = lazy(async () => ({
  default: (await import('./StorageLensGroupsPage')).StorageLensGroupsPage,
}));
const CreateStorageLensGroupPage = lazy(async () => ({
  default: (await import('./CreateStorageLensGroupPage')).CreateStorageLensGroupPage,
}));
const StorageLensGroupPage = lazy(async () => ({
  default: (await import('./StorageLensGroupPage')).StorageLensGroupPage,
}));
const EditStorageLensGroupPage = lazy(async () => ({
  default: (await import('./EditStorageLensGroupPage')).EditStorageLensGroupPage,
}));

const LIST_BREADCRUMB: Breadcrumb = {
  text: 'Storage Lens groups',
  href: storageLensGroupPaths.list,
};

function groupOf(params: RouteParams): string {
  return params.group ?? '';
}

function groupBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = groupOf(params);
  return [LIST_BREADCRUMB, { text: name, href: storageLensGroupPaths.group(name) }];
}

export const storageLensGroupRoutes: ServiceRoute[] = [
  {
    path: storageLensGroupPaths.list,
    component: StorageLensGroupsPage,
    pageTitle: () => 'Storage Lens groups',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: storageLensGroupPaths.create,
    component: CreateStorageLensGroupPage,
    pageTitle: () => 'Create Storage Lens group',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create Storage Lens group', href: storageLensGroupPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: storageLensGroupPaths.groupPattern,
    component: StorageLensGroupPage,
    pageTitle: (params) => `${groupOf(params)} - Storage Lens group`,
    breadcrumbs: groupBreadcrumbs,
  },
  {
    path: storageLensGroupPaths.editPattern,
    component: EditStorageLensGroupPage,
    pageTitle: (params) => `Edit Storage Lens group ${groupOf(params)}`,
    breadcrumbs: (params) => [
      ...groupBreadcrumbs(params),
      { text: 'Edit Storage Lens group', href: storageLensGroupPaths.edit(groupOf(params)) },
    ],
    closesNavigation: true,
  },
];
