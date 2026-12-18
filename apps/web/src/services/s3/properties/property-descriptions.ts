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

export const ABAC_DESCRIPTION =
  'Attribute-based access control (ABAC) is an authorization strategy that defines permissions ' +
  'based on attributes. With ABAC, you can attach tags to your general purpose buckets and AWS ' +
  'Identity and Access Management (IAM) entities (users or roles), then scale access to objects ' +
  'in your S3 general purpose buckets using tag-based policies.';

export const ARCHIVE_CONFIGURATIONS_DESCRIPTION =
  'Enable objects stored in the Intelligent-Tiering storage class to tier-down to the Archive ' +
  'Access tier or the Deep Archive Access tier which are optimized for objects that will be ' +
  'rarely accessed for long periods of time.';

export const ACCESS_LOGGING_DESCRIPTION = 'Log requests for access to your bucket.';

export const EVENT_NOTIFICATIONS_DESCRIPTION =
  'Send a notification when specific events occur in your bucket.';

export const EVENTBRIDGE_DESCRIPTION =
  'For additional capabilities, use Amazon EventBridge to build event-driven applications at ' +
  'scale using S3 event notifications.';

export const EVENTBRIDGE_FIELD_LABEL =
  'Send notifications to Amazon EventBridge for all events in this bucket';

export const TRANSFER_ACCELERATION_DESCRIPTION =
  'Use an accelerated endpoint for faster data transfers.';

export const REQUESTER_PAYS_DESCRIPTION =
  'When enabled, the requester pays for requests and data transfer costs, and anonymous access ' +
  'to this bucket is disabled.';

export const STATIC_WEBSITE_DESCRIPTION = 'Use this bucket to host a website or redirect requests.';
