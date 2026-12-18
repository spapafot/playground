import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { storageLensPaths } from './storage-lens-paths';

const DashboardListPage = lazy(async () => ({
  default: (await import('./DashboardListPage')).DashboardListPage,
}));
const CreateDashboardPage = lazy(async () => ({
  default: (await import('./CreateDashboardPage')).CreateDashboardPage,
}));
const DashboardPage = lazy(async () => ({
  default: (await import('./DashboardPage')).DashboardPage,
}));
const EditDashboardPage = lazy(async () => ({
  default: (await import('./EditDashboardPage')).EditDashboardPage,
}));

const LIST_BREADCRUMB: Breadcrumb = {
  text: 'Storage Lens dashboards',
  href: storageLensPaths.list,
};

function dashboardOf(params: RouteParams): string {
  return params.dashboard ?? '';
}

function dashboardBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = dashboardOf(params);
  return [LIST_BREADCRUMB, { text: name, href: storageLensPaths.dashboard(name) }];
}

export const storageLensRoutes: ServiceRoute[] = [
  {
    path: storageLensPaths.list,
    component: DashboardListPage,
    pageTitle: () => 'S3 Storage Lens dashboards',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: storageLensPaths.create,
    component: CreateDashboardPage,
    pageTitle: () => 'Create S3 Storage Lens dashboard',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create dashboard', href: storageLensPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: storageLensPaths.dashboardPattern,
    component: DashboardPage,
    pageTitle: (params) => `${dashboardOf(params)} - S3 Storage Lens dashboard`,
    breadcrumbs: dashboardBreadcrumbs,
  },
  {
    path: storageLensPaths.editPattern,
    component: EditDashboardPage,
    pageTitle: (params) => `Edit S3 Storage Lens dashboard ${dashboardOf(params)}`,
    breadcrumbs: (params) => [
      ...dashboardBreadcrumbs(params),
      { text: 'Edit dashboard', href: storageLensPaths.edit(dashboardOf(params)) },
    ],
    closesNavigation: true,
  },
];
