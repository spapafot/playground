import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import {
  BUCKETS_BREADCRUMB,
  buildActionBreadcrumbs,
  buildBucketTitle,
  buildFolderBreadcrumbs,
  readBucketName,
  readPrefix,
} from './s3-breadcrumbs';
import { bucketSettingRoutes } from './s3-bucket-routes';
import { getObjectName, getParentPrefix } from './s3-format';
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
const DeleteObjectsPage = lazy(async () => ({
  default: (await import('./DeleteObjectsPage')).DeleteObjectsPage,
}));
const ObjectPage = lazy(async () => ({
  default: (await import('./object/ObjectPage')).ObjectPage,
}));
const UploadPage = lazy(async () => ({
  default: (await import('./upload/UploadPage')).UploadPage,
}));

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
      items: [{ type: 'link', text: 'General purpose buckets', href: s3Paths.buckets }],
    },
  ],
  routes: [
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
    },
    {
      path: s3Paths.emptyBucketPattern,
      component: EmptyBucketPage,
      pageTitle: buildBucketTitle('Empty bucket'),
      breadcrumbs: buildActionBreadcrumbs('Empty bucket', s3Paths.emptyBucket),
    },
    ...bucketSettingRoutes,
    {
      path: s3Paths.createFolderPattern,
      component: CreateFolderPage,
      pageTitle: buildBucketTitle('Create folder'),
      breadcrumbs: buildActionBreadcrumbs('Create folder', s3Paths.createFolder),
    },
    {
      path: s3Paths.deleteObjectsPattern,
      component: DeleteObjectsPage,
      pageTitle: buildBucketTitle('Delete objects'),
      breadcrumbs: buildActionBreadcrumbs('Delete objects', s3Paths.deleteObjects),
    },
    {
      path: s3Paths.uploadPattern,
      component: UploadPage,
      pageTitle: buildBucketTitle('Upload objects'),
      breadcrumbs: buildActionBreadcrumbs('Upload', s3Paths.upload),
    },
    {
      path: s3Paths.objectPattern,
      component: ObjectPage,
      pageTitle: (params, searchParams) =>
        `${readPrefix(searchParams)} - Object in S3 bucket ${readBucketName(params)}`,
      breadcrumbs: (params, searchParams) => {
        const bucketName = readBucketName(params);
        const key = readPrefix(searchParams);
        return [
          ...buildFolderBreadcrumbs(bucketName, getParentPrefix(key)),
          { text: getObjectName(key), href: s3Paths.object(bucketName, key) },
        ];
      },
    },
  ],
};
