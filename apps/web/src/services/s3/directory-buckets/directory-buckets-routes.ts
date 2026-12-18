import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { splitPrefixIntoFolders } from '../s3-format';
import { PREFIX_PARAM, s3Paths, TAB_PARAM } from '../s3-paths';
import { directoryBucketPaths } from './directory-buckets-paths';

const BucketListPage = lazy(async () => ({
  default: (await import('../BucketListPage')).BucketListPage,
}));
const CreateDirectoryBucketPage = lazy(async () => ({
  default: (await import('./CreateDirectoryBucketPage')).CreateDirectoryBucketPage,
}));
const DirectoryBucketPage = lazy(async () => ({
  default: (await import('./DirectoryBucketPage')).DirectoryBucketPage,
}));
const LifecycleRulePage = lazy(async () => ({
  default: (await import('./LifecycleRulePage')).LifecycleRulePage,
}));
const EditDirectoryBucketPolicyPage = lazy(async () => ({
  default: (await import('./EditDirectoryBucketPolicyPage')).EditDirectoryBucketPolicyPage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Directory buckets', href: directoryBucketPaths.list };

function nameOf(params: RouteParams): string {
  return params.bucket ?? '';
}

function detailBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = nameOf(params);
  return [LIST_BREADCRUMB, { text: name, href: directoryBucketPaths.detail(name) }];
}

function lifecycleBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ...detailBreadcrumbs(params),
    {
      text: 'Lifecycle rules',
      href: `${directoryBucketPaths.detail(nameOf(params))}?${TAB_PARAM}=management`,
    },
  ];
}

export const directoryBucketRoutes: ServiceRoute[] = [
  {
    path: directoryBucketPaths.list,
    component: BucketListPage,
    pageTitle: () => 'S3 directory buckets',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: directoryBucketPaths.create,
    component: CreateDirectoryBucketPage,
    pageTitle: () => 'Create S3 directory bucket',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create bucket', href: directoryBucketPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: directoryBucketPaths.detailPattern,
    component: DirectoryBucketPage,
    pageTitle: (params) => `${nameOf(params)} - S3 directory bucket`,
    breadcrumbs: (params, searchParams) => [
      ...detailBreadcrumbs(params),
      ...splitPrefixIntoFolders(searchParams.get(PREFIX_PARAM) ?? '').map((folder) => ({
        text: folder.name,
        href: s3Paths.folder(nameOf(params), folder.prefix),
      })),
    ],
  },
  {
    path: directoryBucketPaths.createLifecycleRulePattern,
    component: LifecycleRulePage,
    pageTitle: (params) => `Create lifecycle rule - S3 directory bucket ${nameOf(params)}`,
    breadcrumbs: (params) => [
      ...lifecycleBreadcrumbs(params),
      {
        text: 'Create lifecycle rule',
        href: directoryBucketPaths.createLifecycleRule(nameOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: directoryBucketPaths.editLifecycleRulePattern,
    component: LifecycleRulePage,
    pageTitle: (params) => `Edit lifecycle rule ${params.rule ?? ''} - S3 directory bucket`,
    breadcrumbs: (params) => [
      ...lifecycleBreadcrumbs(params),
      {
        text: 'Edit lifecycle rule',
        href: directoryBucketPaths.editLifecycleRule(nameOf(params), params.rule ?? ''),
      },
    ],
    closesNavigation: true,
  },
  {
    path: directoryBucketPaths.editPolicyPattern,
    component: EditDirectoryBucketPolicyPage,
    pageTitle: (params) => `Edit bucket policy - S3 directory bucket ${nameOf(params)}`,
    breadcrumbs: (params) => [
      ...detailBreadcrumbs(params),
      { text: 'Edit bucket policy', href: directoryBucketPaths.editPolicy(nameOf(params)) },
    ],
    closesNavigation: true,
  },
];
