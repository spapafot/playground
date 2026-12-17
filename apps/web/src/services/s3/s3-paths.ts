export const S3_BASE_PATH = '/s3';

export const BUCKET_TAB_IDS = ['objects', 'properties', 'permissions'] as const;
export type BucketTabId = (typeof BUCKET_TAB_IDS)[number];
export const DEFAULT_BUCKET_TAB: BucketTabId = 'objects';

export const TAB_PARAM = 'tab';
/** Holds the folder on bucket-level pages and the full object key on the object page. */
export const PREFIX_PARAM = 'prefix';

function encodeBucket(bucketName: string): string {
  return encodeURIComponent(bucketName);
}

function withPrefix(path: string, prefix: string): string {
  return prefix ? `${path}?${PREFIX_PARAM}=${encodeURIComponent(prefix)}` : path;
}

function bucketPath(bucketName: string): string {
  return `${S3_BASE_PATH}/buckets/${encodeBucket(bucketName)}`;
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
  | 'cors';

/** The named configurations a bucket can have many of; each kind has a create and an edit page. */
export type BucketConfigurationKind = 'archive' | 'notification';

export const s3Paths = {
  buckets: `${S3_BASE_PATH}/buckets`,
  createBucket: `${S3_BASE_PATH}/buckets/create`,
  bucketPattern: `${S3_BASE_PATH}/buckets/:bucket`,
  deleteBucketPattern: `${S3_BASE_PATH}/buckets/:bucket/delete`,
  emptyBucketPattern: `${S3_BASE_PATH}/buckets/:bucket/empty`,
  createFolderPattern: `${S3_BASE_PATH}/buckets/:bucket/object/create_folder`,
  deleteObjectsPattern: `${S3_BASE_PATH}/buckets/:bucket/object/delete`,
  objectPattern: `${S3_BASE_PATH}/buckets/:bucket/object`,
  uploadPattern: `${S3_BASE_PATH}/buckets/:bucket/upload`,

  bucket: bucketPath,
  /** The Objects tab of a bucket, opened at a folder. */
  folder: (bucketName: string, prefix: string) => withPrefix(bucketPath(bucketName), prefix),
  bucketTab: (bucketName: string, tabId: BucketTabId) =>
    tabId === DEFAULT_BUCKET_TAB
      ? bucketPath(bucketName)
      : `${bucketPath(bucketName)}?${TAB_PARAM}=${tabId}`,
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
  deleteObjects: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/object/delete`, prefix),
  object: (bucketName: string, key: string) => withPrefix(`${bucketPath(bucketName)}/object`, key),
  upload: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/upload`, prefix),
};
