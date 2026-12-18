import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { tableDashboardPaths } from './table-dashboards-paths';

const CreateTableDashboardPage = lazy(async () => ({
  default: (await import('./CreateTableDashboardPage')).CreateTableDashboardPage,
}));
const TableDashboardPage = lazy(async () => ({
  default: (await import('./TableDashboardPage')).TableDashboardPage,
}));
const EditTableDashboardPage = lazy(async () => ({
  default: (await import('./EditTableDashboardPage')).EditTableDashboardPage,
}));

const LIST_BREADCRUMB: Breadcrumb = {
  text: 'Storage Lens dashboards',
  href: tableDashboardPaths.list,
};

function dashboardOf(params: RouteParams): string {
  return params.dashboard ?? '';
}

function dashboardBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = dashboardOf(params);
  return [LIST_BREADCRUMB, { text: name, href: tableDashboardPaths.dashboard(name) }];
}

/** S3 Storage Lens for Tables dashboards. Their list is a tab of the "S3 Storage Lens" page. */
export const tableDashboardRoutes: ServiceRoute[] = [
  {
    path: tableDashboardPaths.create,
    component: CreateTableDashboardPage,
    pageTitle: () => 'Create S3 Storage Lens for Tables dashboard',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create dashboard', href: tableDashboardPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: tableDashboardPaths.dashboardPattern,
    component: TableDashboardPage,
    pageTitle: (params) => `${dashboardOf(params)} - S3 Storage Lens for Tables dashboard`,
    breadcrumbs: dashboardBreadcrumbs,
  },
  {
    path: tableDashboardPaths.editPattern,
    component: EditTableDashboardPage,
    pageTitle: (params) => `Edit S3 Storage Lens for Tables dashboard ${dashboardOf(params)}`,
    breadcrumbs: (params) => [
      ...dashboardBreadcrumbs(params),
      { text: 'Edit dashboard', href: tableDashboardPaths.edit(dashboardOf(params)) },
    ],
    closesNavigation: true,
  },
];
