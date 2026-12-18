import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { tableBucketPaths } from './table-buckets-paths';
import type { TableId } from './table-buckets-types';

const TableBucketListPage = lazy(async () => ({
  default: (await import('./TableBucketListPage')).TableBucketListPage,
}));
const CreateTableBucketPage = lazy(async () => ({
  default: (await import('./CreateTableBucketPage')).CreateTableBucketPage,
}));
const TableBucketPage = lazy(async () => ({
  default: (await import('./TableBucketPage')).TableBucketPage,
}));
const EditTableBucketPolicyPage = lazy(async () => ({
  default: (await import('./EditTablePoliciesPages')).EditTableBucketPolicyPage,
}));
const CreateTablePage = lazy(async () => ({
  default: (await import('./CreateTablePage')).CreateTablePage,
}));
const TablePage = lazy(async () => ({ default: (await import('./TablePage')).TablePage }));
const EditTablePolicyPage = lazy(async () => ({
  default: (await import('./EditTablePoliciesPages')).EditTablePolicyPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Table buckets', href: tableBucketPaths.list };

function bucketOf(params: RouteParams): string {
  return params.bucket ?? '';
}

function tableOf(params: RouteParams): TableId {
  return {
    bucketName: bucketOf(params),
    namespace: params.namespace ?? '',
    name: params.table ?? '',
  };
}

function bucketBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = bucketOf(params);
  return [LIST_BREADCRUMB, { text: name, href: tableBucketPaths.bucket(name) }];
}

function tableBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const id = tableOf(params);
  return [...bucketBreadcrumbs(params), { text: id.name, href: tableBucketPaths.table(id) }];
}

export const tableBucketRoutes: ServiceRoute[] = [
  {
    path: tableBucketPaths.list,
    component: TableBucketListPage,
    pageTitle: () => 'S3 table buckets',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: tableBucketPaths.create,
    component: CreateTableBucketPage,
    pageTitle: () => 'Create S3 table bucket',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create table bucket', href: tableBucketPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: tableBucketPaths.bucketPattern,
    component: TableBucketPage,
    pageTitle: (params) => `${bucketOf(params)} - S3 table bucket`,
    breadcrumbs: bucketBreadcrumbs,
  },
  {
    path: tableBucketPaths.editBucketPolicyPattern,
    component: EditTableBucketPolicyPage,
    pageTitle: (params) => `Edit table bucket policy - S3 table bucket ${bucketOf(params)}`,
    breadcrumbs: (params) => [
      ...bucketBreadcrumbs(params),
      {
        text: 'Edit table bucket policy',
        href: tableBucketPaths.editBucketPolicy(bucketOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: tableBucketPaths.createTablePattern,
    component: CreateTablePage,
    pageTitle: (params) => `Create table - S3 table bucket ${bucketOf(params)}`,
    breadcrumbs: (params) => [
      ...bucketBreadcrumbs(params),
      { text: 'Create table', href: tableBucketPaths.createTable(bucketOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: tableBucketPaths.tablePattern,
    component: TablePage,
    pageTitle: (params) => `${tableOf(params).name} - S3 table`,
    breadcrumbs: tableBreadcrumbs,
  },
  {
    path: tableBucketPaths.editTablePolicyPattern,
    component: EditTablePolicyPage,
    pageTitle: (params) => `Edit table policy - S3 table ${tableOf(params).name}`,
    breadcrumbs: (params) => [
      ...tableBreadcrumbs(params),
      { text: 'Edit table policy', href: tableBucketPaths.editTablePolicy(tableOf(params)) },
    ],
    closesNavigation: true,
  },
];
