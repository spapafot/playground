import { isDirectoryBucketName } from './directory-buckets/directory-bucket-name';
import { directoryBucketPaths } from './directory-buckets/directory-buckets-paths';

export const S3_BASE_PATH = '/s3';

export const BUCKET_TAB_IDS = [
  'objects',
  'properties',
  'permissions',
  'access-points',
  'file-systems',
] as const;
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

/** The page with the bucket's tabs. Directory buckets have their own. */
function bucketHomePath(bucketName: string): string {
  return isDirectoryBucketName(bucketName)
    ? directoryBucketPaths.detail(bucketName)
    : bucketPath(bucketName);
}

export const s3Paths = {
  buckets: `${S3_BASE_PATH}/buckets`,
  createBucket: `${S3_BASE_PATH}/buckets/create`,
  bucketPattern: `${S3_BASE_PATH}/buckets/:bucket`,
  deleteBucketPattern: `${S3_BASE_PATH}/buckets/:bucket/delete`,
  emptyBucketPattern: `${S3_BASE_PATH}/buckets/:bucket/empty`,
  editVersioningPattern: `${S3_BASE_PATH}/buckets/:bucket/property/versioning/edit`,
  createFolderPattern: `${S3_BASE_PATH}/buckets/:bucket/object/create_folder`,
  deleteObjectsPattern: `${S3_BASE_PATH}/buckets/:bucket/object/delete`,
  objectPattern: `${S3_BASE_PATH}/buckets/:bucket/object`,
  uploadPattern: `${S3_BASE_PATH}/buckets/:bucket/upload`,

  bucket: bucketHomePath,
  /** The Objects tab of a bucket, opened at a folder. */
  folder: (bucketName: string, prefix: string) => withPrefix(bucketHomePath(bucketName), prefix),
  bucketTab: (bucketName: string, tabId: BucketTabId) =>
    tabId === DEFAULT_BUCKET_TAB
      ? bucketHomePath(bucketName)
      : `${bucketHomePath(bucketName)}?${TAB_PARAM}=${tabId}`,
  deleteBucket: (bucketName: string) => `${bucketPath(bucketName)}/delete`,
  emptyBucket: (bucketName: string) => `${bucketPath(bucketName)}/empty`,
  editVersioning: (bucketName: string) => `${bucketPath(bucketName)}/property/versioning/edit`,
  createFolder: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/object/create_folder`, prefix),
  deleteObjects: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/object/delete`, prefix),
  object: (bucketName: string, key: string) => withPrefix(`${bucketPath(bucketName)}/object`, key),
  upload: (bucketName: string, prefix: string) =>
    withPrefix(`${bucketPath(bucketName)}/upload`, prefix),
};
