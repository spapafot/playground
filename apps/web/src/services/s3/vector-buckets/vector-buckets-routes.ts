import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { vectorBucketPaths } from './vector-buckets-paths';

const VectorBucketListPage = lazy(async () => ({
  default: (await import('./VectorBucketListPage')).VectorBucketListPage,
}));
const CreateVectorBucketPage = lazy(async () => ({
  default: (await import('./CreateVectorBucketPage')).CreateVectorBucketPage,
}));
const VectorBucketPage = lazy(async () => ({
  default: (await import('./VectorBucketPage')).VectorBucketPage,
}));
const EditVectorBucketPolicyPage = lazy(async () => ({
  default: (await import('./EditVectorBucketPolicyPage')).EditVectorBucketPolicyPage,
}));
const CreateVectorIndexPage = lazy(async () => ({
  default: (await import('./CreateVectorIndexPage')).CreateVectorIndexPage,
}));
const VectorIndexPage = lazy(async () => ({
  default: (await import('./VectorIndexPage')).VectorIndexPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Vector buckets', href: vectorBucketPaths.list };

function bucketOf(params: RouteParams): string {
  return params.bucket ?? '';
}

function bucketBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = bucketOf(params);
  return [LIST_BREADCRUMB, { text: name, href: vectorBucketPaths.bucket(name) }];
}

export const vectorBucketRoutes: ServiceRoute[] = [
  {
    path: vectorBucketPaths.list,
    component: VectorBucketListPage,
    pageTitle: () => 'S3 vector buckets',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: vectorBucketPaths.create,
    component: CreateVectorBucketPage,
    pageTitle: () => 'Create S3 vector bucket',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create vector bucket', href: vectorBucketPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: vectorBucketPaths.bucketPattern,
    component: VectorBucketPage,
    pageTitle: (params) => `${bucketOf(params)} - S3 vector bucket`,
    breadcrumbs: bucketBreadcrumbs,
  },
  {
    path: vectorBucketPaths.editPolicyPattern,
    component: EditVectorBucketPolicyPage,
    pageTitle: (params) => `Edit vector bucket policy - S3 vector bucket ${bucketOf(params)}`,
    breadcrumbs: (params) => [
      ...bucketBreadcrumbs(params),
      { text: 'Edit vector bucket policy', href: vectorBucketPaths.editPolicy(bucketOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vectorBucketPaths.createIndexPattern,
    component: CreateVectorIndexPage,
    pageTitle: (params) => `Create vector index - S3 vector bucket ${bucketOf(params)}`,
    breadcrumbs: (params) => [
      ...bucketBreadcrumbs(params),
      { text: 'Create vector index', href: vectorBucketPaths.createIndex(bucketOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: vectorBucketPaths.indexPattern,
    component: VectorIndexPage,
    pageTitle: (params) => `${params.index ?? ''} - S3 vector index`,
    breadcrumbs: (params) => {
      const indexName = params.index ?? '';
      return [
        ...bucketBreadcrumbs(params),
        {
          text: indexName,
          href: vectorBucketPaths.index({ bucketName: bucketOf(params), indexName }),
        },
      ];
    },
  },
];
