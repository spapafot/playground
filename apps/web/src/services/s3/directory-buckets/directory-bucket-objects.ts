import type { ObjectActionId, ObjectSettingId } from '../s3-paths';
import { isDirectoryBucketName } from './directory-bucket-name';

/** The one storage class of directory buckets, which no other bucket takes. */
export const DIRECTORY_STORAGE_CLASS = 'EXPRESS_ONEZONE';

/**
 * Directory buckets have no ACLs, object tags or archived objects, and one storage class. The
 * console offers no encryption choice for their objects either.
 */
const DIRECTORY_BUCKET_UNSUPPORTED_ACTIONS: ReadonlySet<string> = new Set<ObjectActionId>([
  'restore',
  'storageclass',
  'encryption',
  'tags',
  'public',
]);

/** Directory buckets have no ACLs and no Object Lock. */
const DIRECTORY_BUCKET_UNSUPPORTED_SETTINGS: ReadonlySet<string> = new Set<ObjectSettingId>([
  'acl',
  'legalhold',
  'retention',
]);

/** Whether the objects of directory buckets have this action or setting page. */
export function isDirectoryObjectPage(pageId: ObjectActionId | ObjectSettingId): boolean {
  return (
    !DIRECTORY_BUCKET_UNSUPPORTED_ACTIONS.has(pageId) &&
    !DIRECTORY_BUCKET_UNSUPPORTED_SETTINGS.has(pageId)
  );
}

/** Whether S3 can carry out an object action in this bucket. */
export function supportsObjectAction(bucketName: string, actionId: string): boolean {
  return !isDirectoryBucketName(bucketName) || !DIRECTORY_BUCKET_UNSUPPORTED_ACTIONS.has(actionId);
}
