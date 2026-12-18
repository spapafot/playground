import { createElement, lazy, type ComponentType } from 'react';

import type { ServiceRoute } from '../types';
import {
  buildActionBreadcrumbs,
  buildBucketTitle,
  buildObjectBreadcrumbs,
  readBucketName,
  readObjectRef,
} from './s3-breadcrumbs';
import { isDirectoryObjectPage } from './directory-buckets/directory-bucket-objects';
import { type ObjectActionId, type ObjectSettingId, s3Paths } from './s3-paths';

const DeleteObjectsPage = lazy(async () => ({
  default: (await import('./object-actions/DeleteObjectsPage')).DeleteObjectsPage,
}));
const CalculateSizePage = lazy(async () => ({
  default: (await import('./object-actions/CalculateSizePage')).CalculateSizePage,
}));
const CopyObjectsPage = lazy(async () => ({
  default: (await import('./object-actions/CopyObjectsPage')).CopyObjectsPage,
}));
const MoveObjectsPage = lazy(async () => ({
  default: (await import('./object-actions/CopyObjectsPage')).MoveObjectsPage,
}));
const RestoreObjectsPage = lazy(async () => ({
  default: (await import('./object-actions/RestoreObjectsPage')).RestoreObjectsPage,
}));
const EditStorageClassPage = lazy(async () => ({
  default: (await import('./object-actions/EditStorageClassPage')).EditStorageClassPage,
}));
const EditObjectEncryptionPage = lazy(async () => ({
  default: (await import('./object-actions/EditObjectEncryptionPage')).EditObjectEncryptionPage,
}));
const EditMetadataPage = lazy(async () => ({
  default: (await import('./object-actions/EditMetadataPage')).EditMetadataPage,
}));
const EditObjectTagsPage = lazy(async () => ({
  default: (await import('./object-actions/EditObjectTagsPage')).EditObjectTagsPage,
}));
const MakePublicPage = lazy(async () => ({
  default: (await import('./object-actions/MakePublicPage')).MakePublicPage,
}));
const RenameObjectPage = lazy(async () => ({
  default: (await import('./object-settings/RenameObjectPage')).RenameObjectPage,
}));
const EditObjectAclPage = lazy(async () => ({
  default: (await import('./object-settings/EditObjectAclPage')).EditObjectAclPage,
}));
const EditLegalHoldPage = lazy(async () => ({
  default: (await import('./object-settings/EditLegalHoldPage')).EditLegalHoldPage,
}));
const EditRetentionPage = lazy(async () => ({
  default: (await import('./object-settings/EditRetentionPage')).EditRetentionPage,
}));

const DirectoryBucketPageGuard = lazy(async () => ({
  default: (await import('./object-actions/DirectoryBucketPageGuard')).DirectoryBucketPageGuard,
}));

/** The page, or a notice for directory buckets when they don't have it. */
function guardPage(
  pageId: ObjectActionId | ObjectSettingId,
  pageName: string,
  page: ComponentType,
  location: 'folder' | 'object',
): ComponentType {
  if (isDirectoryObjectPage(pageId)) return page;
  return function GuardedObjectPage() {
    return createElement(DirectoryBucketPageGuard, { page, pageName, location });
  };
}

function actionRoute(
  actionId: ObjectActionId,
  pageName: string,
  component: ComponentType,
): ServiceRoute {
  return {
    path: s3Paths.objectActionPattern(actionId),
    component: guardPage(actionId, pageName, component, 'folder'),
    pageTitle: buildBucketTitle(pageName),
    breadcrumbs: buildActionBreadcrumbs(pageName, (bucketName, prefix) =>
      s3Paths.objectAction(bucketName, actionId, prefix),
    ),
    closesNavigation: true,
  };
}

function settingRoute(
  settingId: ObjectSettingId,
  pageName: string,
  component: ComponentType,
): ServiceRoute {
  return {
    path: s3Paths.objectSettingPattern(settingId),
    component: guardPage(settingId, pageName, component, 'object'),
    pageTitle: buildBucketTitle(pageName),
    breadcrumbs: (params, searchParams) => {
      const bucketName = readBucketName(params);
      const object = readObjectRef(searchParams);
      return [
        ...buildObjectBreadcrumbs(bucketName, object),
        { text: pageName, href: s3Paths.objectSetting(bucketName, settingId, object) },
      ];
    },
    closesNavigation: true,
  };
}

/** The pages behind the "Actions" menus and the edit buttons of the object page. */
export const objectRoutes: ServiceRoute[] = [
  actionRoute('delete', 'Delete objects', DeleteObjectsPage),
  actionRoute('size', 'Calculate total size', CalculateSizePage),
  actionRoute('copy', 'Copy', CopyObjectsPage),
  actionRoute('move', 'Move', MoveObjectsPage),
  actionRoute('restore', 'Initiate restore', RestoreObjectsPage),
  actionRoute('storageclass', 'Edit storage class', EditStorageClassPage),
  actionRoute('encryption', 'Edit server-side encryption', EditObjectEncryptionPage),
  actionRoute('metadata', 'Edit metadata', EditMetadataPage),
  actionRoute('tags', 'Edit tags', EditObjectTagsPage),
  actionRoute('public', 'Make public', MakePublicPage),
  settingRoute('rename', 'Rename object', RenameObjectPage),
  settingRoute('acl', 'Edit access control list (ACL)', EditObjectAclPage),
  settingRoute('legalhold', 'Edit legal hold', EditLegalHoldPage),
  settingRoute('retention', 'Edit retention', EditRetentionPage),
];
