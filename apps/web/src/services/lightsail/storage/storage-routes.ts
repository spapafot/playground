import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb, name } from '../lightsail-route-helpers';

const StoragePage = lazy(async () => ({
  default: (await import('./StoragePage')).StoragePage,
}));
const CreateBucketPage = lazy(async () => ({
  default: (await import('./CreateBucketPage')).CreateBucketPage,
}));
const BucketPage = lazy(async () => ({
  default: (await import('./bucket/BucketPage')).BucketPage,
}));
const CreateDiskPage = lazy(async () => ({
  default: (await import('./CreateDiskPage')).CreateDiskPage,
}));
const DiskPage = lazy(async () => ({
  default: (await import('./disk/DiskPage')).DiskPage,
}));

const STORAGE = crumb('Storage', lightsailPaths.storage);

/** The Storage page, buckets and disks. Static segments ("create") before ":name". */
export const storageRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.storage,
    component: StoragePage,
    pageTitle: () => 'Storage',
    breadcrumbs: () => [STORAGE],
  },
  {
    path: lightsailPaths.createBucket,
    component: CreateBucketPage,
    pageTitle: () => 'Create a new bucket',
    breadcrumbs: () => [STORAGE, crumb('Create a new bucket', lightsailPaths.createBucket)],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.bucketPattern,
    component: BucketPage,
    pageTitle: (params) => `${name(params)} | Buckets`,
    breadcrumbs: (params) => [STORAGE, crumb(name(params), lightsailPaths.bucket(name(params)))],
  },
  {
    path: lightsailPaths.createDisk,
    component: CreateDiskPage,
    pageTitle: () => 'Create an additional storage disk',
    breadcrumbs: () => [
      STORAGE,
      crumb('Create an additional storage disk', lightsailPaths.createDisk),
    ],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.diskPattern,
    component: DiskPage,
    pageTitle: (params) => `${name(params)} | Disks`,
    breadcrumbs: (params) => [STORAGE, crumb(name(params), lightsailPaths.disk(name(params)))],
  },
];
