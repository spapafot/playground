import { isDirectoryBucketName } from './directory-buckets/directory-bucket-name';
import { directoryBucketPaths } from './directory-buckets/directory-buckets-paths';
import type { ObjectRef } from './s3-types';

export const S3_BASE_PATH = '/s3';

export const BUCKET_TAB_IDS = [
  'objects',
  'metadata',
  'properties',
  'permissions',
  'metrics',
  'management',
  'file-systems',
  'access-points',
] as const;
export type BucketTabId = (typeof BUCKET_TAB_IDS)[number];
export const DEFAULT_BUCKET_TAB: BucketTabId = 'objects';

export const OBJECT_TAB_IDS = ['properties', 'permissions', 'versions'] as const;
export type ObjectTabId = (typeof OBJECT_TAB_IDS)[number];
export const DEFAULT_OBJECT_TAB: ObjectTabId = 'properties';

export const TAB_PARAM = 'tab';
export const VERSION_PARAM = 'versionId';
/** Holds the folder on bucket-level pages and the full object key on the object page. */
export const PREFIX_PARAM = 'prefix';
/** "true" while the Objects tab shows versions, as in the console's URLs. */
export const SHOW_VERSIONS_PARAM = 'showversions';

function encodeBucket(bucketName: string): string {
  return encodeURIComponent(bucketName);
}

function withPrefix(path: string, prefix: string): string {
  return prefix ? `${path}?${PREFIX_PARAM}=${encodeURIComponent(prefix)}` : path;
}

/** A page about one object: its key is in "?prefix=", and a version is named beside it. */
function withObject(path: string, { key, versionId }: ObjectRef): string {
  const version = versionId ? `&${VERSION_PARAM}=${encodeURIComponent(versionId)}` : '';
  return `${withPrefix(path, key)}${version}`;
}

function bucketPath(bucketName: string): string {
  return `${S3_BASE_PATH}/buckets/${encodeBucket(bucketName)}`;
}

/** The page with the bucket's tabs. Directory buckets have their own. */
function bucketHomePath(bucketName: string): string {
  return isDirectoryBucketName(bucketName)
    ? directoryBucketPaths.detail(bucketName)
    : bucketPath(bucketName);
}

/** The settings with an edit page of their own, named as in the console's URLs. */
export type BucketSettingId =
  | 'versioning'
  | 'abac'
  | 'encryption'
  | 'logging'
  | 'eventbridge'
  | 'acceleration'
  | 'objectlock'
  | 'requesterpays'
  | 'website'
  | 'bpa'
  | 'policy'
  | 'oo'
  | 'acl'
  | 'cors'
  | 'transitionsize'
  | 'metadatatables'
  | 'journaltable'
  | 'inventorytable';

/** The named configurations a bucket can have many of; each kind has a create and an edit page. */
export type BucketConfigurationKind =
  'archive' | 'notification' | 'lifecycle' | 'replication' | 'inventory' | 'metrics' | 'analytics';

/** The actions on the objects and folders selected in a list; "?prefix=" names their folder. */
export type ObjectActionId =
  | 'delete'
  | 'size'
  | 'copy'
  | 'move'
  | 'restore'
  | 'storageclass'
  | 'encryption'
  | 'metadata'
  | 'tags'
  | 'public';

/** The pages that edit a single object; "?prefix=" holds its key. */
export type ObjectSettingId = 'rename' | 'acl' | 'legalhold' | 'retention';

export const s3Paths = {
  buckets: `${S3_BASE_PATH}/buckets`,
  createBucket: `${S3_BASE_PATH}/buckets/create`,
  bucketPattern: `${S3_BASE_PATH}/buckets/:bucket`,
  deleteBucketPattern: `${S3_BASE_PATH}/buckets/:bucket/delete`,
  emptyBucketPattern: `${S3_BASE_PATH}/buckets/:bucket/empty`,
  createFolderPattern: `${S3_BASE_PATH}/buckets/:bucket/object/create_folder`,
  objectPattern: `${S3_BASE_PATH}/buckets/:bucket/object`,
  uploadPattern: `${S3_BASE_PATH}/buckets/:bucket/upload`,

  bucket: bucketHomePath,
  /** The Objects tab of a bucket, opened at a folder, with its versions when asked. */
  folder: (bucketName: string, prefix: string, showsVersions = false) => {
    const path = withPrefix(bucketHomePath(bucketName), prefix);
    if (!showsVersions) return path;
    return `${path}${path.includes('?') ? '&' : '?'}${SHOW_VERSIONS_PARAM}=true`;
  },
  bucketTab: (bucketName: string, tabId: BucketTabId) =>
    tabId === DEFAULT_BUCKET_TAB
      ? bucketHomePath(bucketName)
      : `${bucketHomePath(bucketName)}?${TAB_PARAM}=${tabId}`,
  deleteBucket: (bucketName: string) => `${bucketPath(bucketName)}/delete`,
  emptyBucket: (bucketName: string) => `${bucketPath(bucketName)}/empty`,
  editSettingPattern: (settingId: BucketSettingId) =>
    `${S3_BASE_PATH}/buckets/:bucket/property/${settingId}/edit`,
  editSetting: (bucketName: string, settingId: BucketSettingId) =>
    `${bucketPath(bucketName)}/property/${settingId}/edit`,
  createConfigurationPattern: (kind: BucketConfigurationKind) =>
    `${S3_BASE_PATH}/buckets/:bucket/${kind}/create`,
  createConfiguration: (bucketName: string, kind: BucketConfigurationKind) =>
    `${bucketPath(bucketName)}/${kind}/create`,
  editConfigurationPattern: (kind: BucketConfigurationKind) =>
    `${S3_BASE_PATH}/buckets/:bucket/${kind}/:name/edit`,
  editConfiguration: (bucketName: string, kind: BucketConfigurationKind, name: string) =>
    `${bucketPath(bucketName)}/${kind}/${encodeURIComponent(name)}/edit`,
  createFolder: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/object/create_folder`, prefix),
  objectActionPattern: (actionId: ObjectActionId) =>
    `${S3_BASE_PATH}/buckets/:bucket/object/${actionId}`,
  objectAction: (bucketName: string, actionId: ObjectActionId, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/object/${actionId}`, prefix),
  objectSettingPattern: (settingId: ObjectSettingId) =>
    `${S3_BASE_PATH}/buckets/:bucket/object/${settingId}`,
  objectSetting: (bucketName: string, settingId: ObjectSettingId, object: ObjectRef) =>
    withObject(`${bucketPath(bucketName)}/object/${settingId}`, object),
  object: (bucketName: string, object: ObjectRef, tabId: ObjectTabId = DEFAULT_OBJECT_TAB) => {
    const path = withObject(`${bucketPath(bucketName)}/object`, object);
    return tabId === DEFAULT_OBJECT_TAB ? path : `${path}&${TAB_PARAM}=${tabId}`;
  },
  upload: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/upload`, prefix),
};
