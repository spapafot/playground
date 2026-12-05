/** Container descriptions the console repeats on Create bucket and on the Properties tab. */
export const VERSIONING_DESCRIPTION =
  'Versioning is a means of keeping multiple variants of an object in the same bucket. You can ' +
  'use versioning to preserve, retrieve, and restore every version of every object stored in ' +
  'your Amazon S3 bucket. With versioning, you can easily recover from both unintended user ' +
  'actions and application failures.';

export const DEFAULT_ENCRYPTION_DESCRIPTION =
  'Server-side encryption is automatically applied to new objects stored in this bucket.';

export const OBJECT_LOCK_DESCRIPTION =
  'Store objects using a write-once-read-many (WORM) model to help you prevent objects from ' +
  'being deleted or overwritten for a fixed amount of time or indefinitely. Object Lock works ' +
  'only in versioned buckets.';

export const MFA_DELETE_DESCRIPTION =
  'An additional layer of security that requires multi-factor authentication for changing ' +
  'Bucket Versioning settings and permanently deleting object versions. To modify MFA delete ' +
  'settings, use the AWS CLI, AWS SDK, or the Amazon S3 REST API.';
