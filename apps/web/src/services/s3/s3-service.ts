import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition, ServiceRoute } from '../types';
import { BucketPagesNavigation } from './directory-buckets/BucketPagesNavigation';
import {
  BUCKETS_BREADCRUMB,
  buildActionBreadcrumbs,
  buildBucketTitle,
  buildFolderBreadcrumbs,
  buildObjectBreadcrumbs,
  readBucketName,
  readObjectRef,
  readPrefix,
} from './s3-breadcrumbs';
import { s3AreaNavItems, s3AreaRoutes, s3BucketTypeNavItems } from './s3-area-navigation';
import { bucketSettingRoutes } from './s3-bucket-routes';
import { objectRoutes } from './s3-object-routes';
import { S3_BASE_PATH, s3Paths } from './s3-paths';

const BucketListPage = lazy(async () => ({
  default: (await import('./BucketListPage')).BucketListPage,
}));
const BucketDetailPage = lazy(async () => ({
  default: (await import('./BucketDetailPage')).BucketDetailPage,
}));
const CreateBucketPage = lazy(async () => ({
  default: (await import('./create-bucket/CreateBucketPage')).CreateBucketPage,
}));
const DeleteBucketPage = lazy(async () => ({
  default: (await import('./DeleteBucketPage')).DeleteBucketPage,
}));
const EmptyBucketPage = lazy(async () => ({
  default: (await import('./EmptyBucketPage')).EmptyBucketPage,
}));
const CreateFolderPage = lazy(async () => ({
  default: (await import('./CreateFolderPage')).CreateFolderPage,
}));
const ObjectPage = lazy(async () => ({
  default: (await import('./object/ObjectPage')).ObjectPage,
}));
const UploadPage = lazy(async () => ({
  default: (await import('./upload/UploadPage')).UploadPage,
}));

/** Directory buckets share the pages under a bucket's path, but not its side navigation link. */
function withBucketNavigation(routes: ServiceRoute[]): ServiceRoute[] {
  return routes.map((route) =>
    route.path.startsWith(s3Paths.bucketPattern)
      ? { ...route, sideNavigation: BucketPagesNavigation }
      : route,
  );
}

export const s3Service: ServiceDefinition = {
  id: 's3',
  name: 'S3',
  fullName: 'Amazon S3',
  documentTitleName: 'S3',
  description: 'Scalable Storage in the Cloud',
  category: 'Storage',
  icon: SERVICE_ICONS.s3,
  basePath: S3_BASE_PATH,
  homePath: s3Paths.buckets,
  navItems: [
    {
      type: 'section',
      text: 'Buckets',
      items: [
        { type: 'link', text: 'General purpose buckets', href: s3Paths.buckets },
        ...s3BucketTypeNavItems,
      ],
    },
    ...s3AreaNavItems,
  ],
  routes: withBucketNavigation([
    {
      path: s3Paths.buckets,
      component: BucketListPage,
      pageTitle: () => 'S3 buckets',
      // The console's bucket list shows only the "Amazon S3" root crumb
      breadcrumbs: () => [],
    },
    {
      // Listed before the bucket pattern, which would otherwise read "create" as a bucket name.
      path: s3Paths.createBucket,
      component: CreateBucketPage,
      pageTitle: () => 'Create S3 bucket',
      breadcrumbs: () => [
        BUCKETS_BREADCRUMB,
        { text: 'Create bucket', href: s3Paths.createBucket },
      ],
      closesNavigation: true,
    },
    {
      path: s3Paths.bucketPattern,
      component: BucketDetailPage,
      pageTitle: (params) => `${readBucketName(params)} - S3 bucket`,
      breadcrumbs: (params, searchParams) =>
        buildFolderBreadcrumbs(readBucketName(params), readPrefix(searchParams)),
    },
    {
      path: s3Paths.deleteBucketPattern,
      component: DeleteBucketPage,
      pageTitle: buildBucketTitle('Delete bucket'),
      breadcrumbs: buildActionBreadcrumbs('Delete bucket', s3Paths.deleteBucket),
      closesNavigation: true,
    },
    {
      path: s3Paths.emptyBucketPattern,
      component: EmptyBucketPage,
      pageTitle: buildBucketTitle('Empty bucket'),
      breadcrumbs: buildActionBreadcrumbs('Empty bucket', s3Paths.emptyBucket),
      closesNavigation: true,
    },
    ...bucketSettingRoutes,
    {
      path: s3Paths.createFolderPattern,
      component: CreateFolderPage,
      pageTitle: buildBucketTitle('Create folder'),
      breadcrumbs: buildActionBreadcrumbs('Create folder', s3Paths.createFolder),
      closesNavigation: true,
    },
    ...objectRoutes,
    {
      path: s3Paths.uploadPattern,
      component: UploadPage,
      pageTitle: buildBucketTitle('Upload objects'),
      breadcrumbs: buildActionBreadcrumbs('Upload', s3Paths.upload),
      closesNavigation: true,
    },
    {
      path: s3Paths.objectPattern,
      component: ObjectPage,
      pageTitle: (params, searchParams) =>
        `${readPrefix(searchParams)} - Object in S3 bucket ${readBucketName(params)}`,
      breadcrumbs: (params, searchParams) =>
        buildObjectBreadcrumbs(readBucketName(params), readObjectRef(searchParams)),
    },
    ...s3AreaRoutes,
  ]),
};
