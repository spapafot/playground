/**
 * One independently loaded part of a bucket settings response. The emulator may lack a single
 * operation, so every section reports its own outcome. A null value means "not configured".
 */
export type Section<T> =
  { status: 'ok'; value: T } | { status: 'unsupported' } | { status: 'error'; message: string };

/** The same outcome with another shape of value. */
export function mapSection<From, To>(
  section: Section<From>,
  toValue: (value: From) => To,
): Section<To> {
  return section.status === 'ok' ? { status: 'ok', value: toValue(section.value) } : section;
}

export type VersioningStatus = 'Enabled' | 'Suspended' | 'Disabled';
export type EncryptionType = 'AES256' | 'aws:kms' | 'aws:kms:dsse';

export interface BucketVersioning {
  status: VersioningStatus;
  mfaDelete: 'Enabled' | 'Disabled';
}

export interface BucketEncryption {
  type: EncryptionType;
  /** Null for SSE-S3 and for the default aws/s3 key. */
  kmsKeyId: string | null;
  bucketKeyEnabled: boolean;
  isSseCBlocked: boolean;
}

export type RetentionMode = 'GOVERNANCE' | 'COMPLIANCE';
export type RetentionUnit = 'days' | 'years';

export interface DefaultRetention {
  mode: RetentionMode;
  period: number;
  unit: RetentionUnit;
}

export interface BucketObjectLock {
  enabled: boolean;
  defaultRetention: DefaultRetention | null;
}

export type TagMap = Record<string, string>;

/** What a form sends, so that only the tags which the user changed are saved. */
export interface TagsChange {
  tags: TagMap;
  /** The tags that the form was opened with. */
  loaded: TagMap;
}

/** Which objects a configuration applies to; empty means every object. */
export interface ObjectFilter {
  prefix: string;
  tags: TagMap;
}

/** An Intelligent-Tiering Archive configuration. */
export interface ArchiveConfiguration {
  name: string;
  enabled: boolean;
  filter: ObjectFilter;
  archiveAccessDays: number | null;
  deepArchiveAccessDays: number | null;
}

export interface AccessLogging {
  targetBucket: string;
  targetPrefix: string;
  keyFormat: 'simple' | 'event-time' | 'delivery-time';
}

export type NotificationDestinationType = 'lambda' | 'sns' | 'sqs';

export interface EventNotificationInput {
  name: string;
  events: string[];
  prefix: string;
  suffix: string;
  destinationArn: string;
}

export interface EventNotification extends EventNotificationInput {
  destinationType: NotificationDestinationType;
}

export interface BucketNotifications {
  eventBridgeEnabled: boolean;
  eventNotifications: EventNotification[];
}

export type WebsiteProtocol = 'http' | 'https';

export type StaticWebsiteInput =
  | {
      hostingType: 'host';
      indexDocument: string;
      errorDocument: string | null;
      redirectionRules: unknown[];
    }
  | { hostingType: 'redirect'; hostName: string; protocol: WebsiteProtocol | null };

export type StaticWebsite = StaticWebsiteInput & { endpoint: string };

export interface BucketProperties {
  versioning: Section<BucketVersioning>;
  abac: Section<{ enabled: boolean }>;
  tags: Section<TagMap>;
  encryption: Section<BucketEncryption | null>;
  archiveConfigurations: Section<ArchiveConfiguration[]>;
  accessLogging: Section<AccessLogging | null>;
  notifications: Section<BucketNotifications>;
  transferAcceleration: Section<{ enabled: boolean }>;
  objectLock: Section<BucketObjectLock>;
  requesterPays: Section<{ enabled: boolean }>;
  website: Section<StaticWebsite | null>;
}

export interface PublicAccessBlock {
  blockPublicAcls: boolean;
  ignorePublicAcls: boolean;
  blockPublicPolicy: boolean;
  restrictPublicBuckets: boolean;
}

export type AclPermission = 'READ' | 'WRITE' | 'READ_ACP' | 'WRITE_ACP';
export type AclGranteeType =
  'owner' | 'everyone' | 'authenticated-users' | 'log-delivery' | 'account';

export interface AclGrant {
  grantee: AclGranteeType;
  /** Canonical user ID of the owner or another account; null for the predefined groups. */
  canonicalId: string | null;
  permissions: AclPermission[];
}

export interface AccessControlList {
  ownerId: string | null;
  grants: AclGrant[];
}

export type BucketAccess = 'public' | 'objects-can-be-public' | 'not-public';
export type ObjectOwnership = 'BucketOwnerEnforced' | 'BucketOwnerPreferred' | 'ObjectWriter';

export interface BucketPermissions {
  /** Derived from the other sections; null when one of them could not be read. */
  access: BucketAccess | null;
  publicAccessBlock: Section<PublicAccessBlock | null>;
  /** Bucket policy as a JSON string. */
  policy: Section<string | null>;
  /** Null for a bucket without ownership controls, which acts as "BucketOwnerEnforced". */
  ownership: Section<ObjectOwnership | null>;
  acl: Section<AccessControlList>;
  /** CORS rules as a JSON string. */
  cors: Section<string | null>;
}

export type BucketNamespace = 'global' | 'account-regional';

export interface CreateBucketInput {
  name: string;
  namespace: BucketNamespace;
  ownership: ObjectOwnership;
  publicAccessBlock: PublicAccessBlock;
  versioning: boolean;
  objectLock: boolean;
  encryption: Omit<BucketEncryption, 'isSseCBlocked'>;
  tags?: TagMap;
}

export interface ObjectFolder {
  prefix: string;
}

/** The temporary copy of an archived object. */
export interface ObjectRestore {
  isOngoing: boolean;
  expiresAt: string | null;
}

export interface ObjectSummary {
  key: string;
  size: number;
  lastModified: string | null;
  etag: string;
  storageClass: string | null;
  /** Null for an object that was never restored. */
  restore: ObjectRestore | null;
}

export interface ObjectListPage {
  folders: ObjectFolder[];
  objects: ObjectSummary[];
  nextContinuationToken: string | null;
}

export interface ObjectListing {
  folders: ObjectFolder[];
  objects: ObjectSummary[];
  /** True when the listing stopped at the page cap before the emulator ran out of objects. */
  isTruncated: boolean;
}

export interface ObjectVersion extends Omit<ObjectSummary, 'etag'> {
  etag: string | null;
  /** "null" for an object written while the bucket was not versioned. */
  versionId: string;
  isLatest: boolean;
  isDeleteMarker: boolean;
}

export interface VersionMarker {
  keyMarker: string;
  versionIdMarker: string | null;
}

export interface VersionListPage {
  folders: ObjectFolder[];
  versions: ObjectVersion[];
  nextMarker: VersionMarker | null;
}

export interface VersionListing {
  folders: ObjectFolder[];
  versions: ObjectVersion[];
  isTruncated: boolean;
}

export interface ObjectChecksum {
  algorithm: string;
  type: string | null;
  value: string;
}

export interface ObjectRetention {
  mode: RetentionMode;
  /** ISO date. */
  retainUntil: string;
}

export interface ObjectDetail {
  key: string;
  size: number;
  contentType: string | null;
  lastModified: string | null;
  etag: string | null;
  storageClass: string | null;
  versionId: string | null;
  /** User-defined metadata, without the "x-amz-meta-" prefix. */
  metadata: Record<string, string>;
  /** System metadata by header name, for example Content-Type. */
  systemMetadata: Record<string, string>;
  tags: TagMap;
  encryption: {
    type: EncryptionType;
    kmsKeyId: string | null;
    bucketKeyEnabled: boolean;
  } | null;
  checksum: ObjectChecksum | null;
  owner: string | null;
  restore: ObjectRestore | null;
  replicationStatus: string | null;
  expiration: { date: string; ruleName: string } | null;
  legalHold: boolean;
  retention: ObjectRetention | null;
}

/** One object, or one version of it. */
export interface ObjectRef {
  key: string;
  versionId?: string;
}

export interface DeleteObjectsInput {
  keys: string[];
  versions: { key: string; versionId: string }[];
  prefixes: string[];
}

export interface ActionFailure {
  key: string;
  message: string;
}

export interface DeleteResult {
  deletedCount: number;
  failed: ActionFailure[];
}

export type DownloadDisposition = 'attachment' | 'inline';

/** Router state that carries the selected rows to the page of an object action. */
export interface ObjectSelectionState {
  rows: ObjectRow[];
  /** Where the page goes back to; the folder of the objects when it is not set. */
  returnPath?: string;
}

export interface FileRow {
  kind: 'file';
  key: string;
  name: string;
  size: number;
  lastModified: string | null;
  storageClass: string | null;
  /** Set on the rows of a versions table. */
  version?: { id: string; isLatest: boolean; isDeleteMarker: boolean };
  restore: ObjectRestore | null;
}

/** A row of an objects table: a folder (common prefix) or a file (object). */
export type ObjectRow = { kind: 'folder'; key: string; name: string } | FileRow;
