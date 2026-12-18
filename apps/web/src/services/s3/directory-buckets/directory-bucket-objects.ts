import type { ObjectActionId } from '../s3-paths';
import { isDirectoryBucketName } from './directory-bucket-name';

/** The one storage class of directory buckets, which no other bucket takes. */
export const DIRECTORY_STORAGE_CLASS = 'EXPRESS_ONEZONE';

/** Directory buckets have no ACLs, object tags or archived objects, and one storage class. */
const DIRECTORY_BUCKET_UNSUPPORTED_ACTIONS: ReadonlySet<string> = new Set<ObjectActionId>([
  'restore',
  'storageclass',
  'tags',
  'public',
]);

/** Whether S3 can carry out an object action in this bucket. */
export function supportsObjectAction(bucketName: string, actionId: string): boolean {
  return !isDirectoryBucketName(bucketName) || !DIRECTORY_BUCKET_UNSUPPORTED_ACTIONS.has(actionId);
}
