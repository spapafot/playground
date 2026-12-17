/**
 * One independently loaded part of a bucket settings response. The emulator may lack a single
 * operation, so every section reports its own outcome. A null value means "not configured".
 */
export type Section<T> =
  { status: 'ok'; value: T } | { status: 'unsupported' } | { status: 'error'; message: string };

export type VersioningStatus = 'Enabled' | 'Suspended' | 'Disabled';
export type EncryptionType = 'AES256' | 'aws:kms' | 'aws:kms:dsse';

export interface BucketVersioning {
  status: VersioningStatus;
  mfaDelete: 'Enabled' | 'Disabled';
}

export interface BucketEncryption {
  type: EncryptionType;
  bucketKeyEnabled: boolean;
}

export interface BucketObjectLock {
  enabled: boolean;
}

export type TagMap = Record<string, string>;

export interface BucketProperties {
  versioning: Section<BucketVersioning>;
  tags: Section<TagMap>;
  encryption: Section<BucketEncryption | null>;
  objectLock: Section<BucketObjectLock>;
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

export interface CreateBucketInput {
  name: string;
  versioning?: boolean;
  objectLock?: boolean;
  tags?: TagMap;
}

export interface ObjectFolder {
  prefix: string;
}

export interface ObjectSummary {
  key: string;
  size: number;
  lastModified: string | null;
  etag: string;
  storageClass: string | null;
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

export interface ObjectDetail {
  key: string;
  size: number;
  contentType: string | null;
  lastModified: string | null;
  etag: string;
  storageClass: string | null;
  versionId: string | null;
  /** User-defined metadata, without the "x-amz-meta-" prefix. */
  metadata: Record<string, string>;
  /** System metadata by header name, for example Content-Type. */
  systemMetadata: Record<string, string>;
  tags: TagMap;
  serverSideEncryption: string | null;
  owner: string | null;
}

export interface DeleteObjectsInput {
  keys: string[];
  prefixes: string[];
}

export interface DeletedCount {
  deletedCount: number;
}

export type DownloadDisposition = 'attachment' | 'inline';

/** Router state that carries the Objects tab selection to the Delete objects page. */
export interface DeleteObjectsLocationState {
  rows: ObjectRow[];
}

/** A row of an objects table: a folder (common prefix) or a file (object). */
export type ObjectRow =
  | { kind: 'folder'; key: string; name: string }
  | {
      kind: 'file';
      key: string;
      name: string;
      size: number;
      lastModified: string | null;
      storageClass: string | null;
    };
