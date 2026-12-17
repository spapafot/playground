import { lazy, type ComponentType } from 'react';

import type { ServiceRoute } from '../types';
import { buildBucketTitle, buildSettingBreadcrumbs } from './s3-breadcrumbs';
import { s3Paths, type BucketConfigurationKind, type BucketSettingId } from './s3-paths';

const EditBucketVersioningPage = lazy(async () => ({
  default: (await import('./EditBucketVersioningPage')).EditBucketVersioningPage,
}));
const EditAbacPage = lazy(async () => ({
  default: (await import('./properties/EditAbacPage')).EditAbacPage,
}));
const EditEncryptionPage = lazy(async () => ({
  default: (await import('./properties/EditEncryptionPage')).EditEncryptionPage,
}));
const ArchiveConfigurationPage = lazy(async () => ({
  default: (await import('./properties/ArchiveConfigurationPage')).ArchiveConfigurationPage,
}));
const EditAccessLoggingPage = lazy(async () => ({
  default: (await import('./properties/EditAccessLoggingPage')).EditAccessLoggingPage,
}));
const EventNotificationPage = lazy(async () => ({
  default: (await import('./notifications/EventNotificationPage')).EventNotificationPage,
}));
const EditEventBridgePage = lazy(async () => ({
  default: (await import('./notifications/EditEventBridgePage')).EditEventBridgePage,
}));
const EditTransferAccelerationPage = lazy(async () => ({
  default: (await import('./properties/EditTransferAccelerationPage')).EditTransferAccelerationPage,
}));
const EditObjectLockPage = lazy(async () => ({
  default: (await import('./properties/EditObjectLockPage')).EditObjectLockPage,
}));
const EditRequesterPaysPage = lazy(async () => ({
  default: (await import('./properties/EditRequesterPaysPage')).EditRequesterPaysPage,
}));
const EditWebsitePage = lazy(async () => ({
  default: (await import('./properties/EditWebsitePage')).EditWebsitePage,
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

/** The create and the edit page of one kind of named configuration. */
function configurationRoutes(
  kind: BucketConfigurationKind,
  itemLabel: string,
  component: ComponentType,
): ServiceRoute[] {
  const createName = `Create ${itemLabel}`;
  const editName = `Edit ${itemLabel}`;
  return [
    {
      path: s3Paths.createConfigurationPattern(kind),
      component,
      pageTitle: buildBucketTitle(createName),
      breadcrumbs: buildSettingBreadcrumbs(createName, (bucketName) =>
        s3Paths.createConfiguration(bucketName, kind),
      ),
      closesNavigation: true,
    },
    {
      path: s3Paths.editConfigurationPattern(kind),
      component,
      pageTitle: buildBucketTitle(editName),
      breadcrumbs: buildSettingBreadcrumbs(editName, (bucketName, name) =>
        s3Paths.editConfiguration(bucketName, kind, name),
      ),
      closesNavigation: true,
    },
  ];
}

/** The edit pages behind the bucket page's Properties and Permissions tabs. */
export const bucketSettingRoutes: ServiceRoute[] = [
  editRoute('versioning', 'Edit Bucket Versioning', EditBucketVersioningPage),
  editRoute('abac', 'Edit Bucket ABAC', EditAbacPage),
  editRoute('encryption', 'Edit default encryption', EditEncryptionPage),
  ...configurationRoutes('archive', 'archive configuration', ArchiveConfigurationPage),
  editRoute('logging', 'Edit server access logging', EditAccessLoggingPage),
  ...configurationRoutes('notification', 'event notification', EventNotificationPage),
  editRoute('eventbridge', 'Edit Amazon EventBridge', EditEventBridgePage),
  editRoute('acceleration', 'Edit Transfer acceleration', EditTransferAccelerationPage),
  editRoute('objectlock', 'Edit Object Lock', EditObjectLockPage),
  editRoute('requesterpays', 'Edit Requester pays', EditRequesterPaysPage),
  editRoute('website', 'Edit static website hosting', EditWebsitePage),
  editRoute('bpa', 'Edit Block public access (bucket settings)', EditPublicAccessPage),
  editRoute('policy', 'Edit bucket policy', EditBucketPolicyPage),
  editRoute('oo', 'Edit Object Ownership', EditObjectOwnershipPage),
  editRoute('acl', 'Edit access control list (ACL)', EditBucketAclPage),
  editRoute('cors', 'Edit cross-origin resource sharing (CORS)', EditCorsPage),
];
