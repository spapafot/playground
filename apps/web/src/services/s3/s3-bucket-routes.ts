import { lazy, type ComponentType } from 'react';

import type { ServiceRoute } from '../types';
import { buildBucketTitle, buildSettingBreadcrumbs } from './s3-breadcrumbs';
import { s3Paths, type BucketSettingId } from './s3-paths';

const EditBucketVersioningPage = lazy(async () => ({
  default: (await import('./EditBucketVersioningPage')).EditBucketVersioningPage,
}));
const EditPublicAccessPage = lazy(async () => ({
  default: (await import('./permissions/EditPublicAccessPage')).EditPublicAccessPage,
}));
const EditBucketPolicyPage = lazy(async () => ({
  default: (await import('./permissions/EditBucketPolicyPage')).EditBucketPolicyPage,
}));
const EditObjectOwnershipPage = lazy(async () => ({
  default: (await import('./permissions/EditObjectOwnershipPage')).EditObjectOwnershipPage,
}));
const EditBucketAclPage = lazy(async () => ({
  default: (await import('./permissions/EditBucketAclPage')).EditBucketAclPage,
}));
const EditCorsPage = lazy(async () => ({
  default: (await import('./permissions/EditCorsPage')).EditCorsPage,
}));

function editRoute(
  settingId: BucketSettingId,
  pageName: string,
  component: ComponentType,
): ServiceRoute {
  return {
    path: s3Paths.editSettingPattern(settingId),
    component,
    pageTitle: buildBucketTitle(pageName),
    breadcrumbs: buildSettingBreadcrumbs(pageName, (bucketName) =>
      s3Paths.editSetting(bucketName, settingId),
    ),
    closesNavigation: true,
  };
}

/** The edit pages behind the bucket page's Properties and Permissions tabs. */
export const bucketSettingRoutes: ServiceRoute[] = [
  editRoute('versioning', 'Edit Bucket Versioning', EditBucketVersioningPage),
  editRoute('bpa', 'Edit Block public access (bucket settings)', EditPublicAccessPage),
  editRoute('policy', 'Edit bucket policy', EditBucketPolicyPage),
  editRoute('oo', 'Edit Object Ownership', EditObjectOwnershipPage),
  editRoute('acl', 'Edit access control list (ACL)', EditBucketAclPage),
  editRoute('cors', 'Edit cross-origin resource sharing (CORS)', EditCorsPage),
];
