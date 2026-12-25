import type { PublicAccessBlock, TagMap } from '../s3-types';

export type NetworkOrigin = 'Internet' | 'VPC';
export type AccessPointBucketType = 'general-purpose' | 'directory';

/** The object operations a scope can allow, in the console's order. */
export const SCOPE_PERMISSIONS = [
  'GetObject',
  'GetObjectAttributes',
  'ListMultipartUploadParts',
  'ListBucket',
  'ListBucketMultipartUploads',
  'PutObject',
  'DeleteObject',
  'AbortMultipartUpload',
] as const;

export type ScopePermission = (typeof SCOPE_PERMISSIONS)[number];

/** Limits an access point of a directory bucket; empty lists limit nothing. */
export interface AccessPointScope {
  prefixes: string[];
  permissions: ScopePermission[];
}

/** Loaded is the scope as the page last read it. */
export interface ScopeChange extends AccessPointScope {
  loaded?: AccessPointScope;
}

export interface AccessPointSummary {
  name: string;
  bucket: string;
  bucketAccountId: string | null;
  networkOrigin: NetworkOrigin;
  vpcId: string | null;
  /** Works as a bucket name in object requests. */
  alias: string | null;
  arn: string;
  bucketType: AccessPointBucketType;
}

export interface AccessPointDetail extends AccessPointSummary {
  creationDate: string | null;
  publicAccessBlock: PublicAccessBlock;
  policy: string | null;
  isPolicyPublic: boolean;
  tags: TagMap;
  /** Null for access points of general purpose buckets. */
  scope: AccessPointScope | null;
}

export interface CreateAccessPointInput {
  name: string;
  bucket: string;
  vpcId?: string;
  publicAccessBlock: PublicAccessBlock;
  policy?: string;
  tags?: TagMap;
  scope?: AccessPointScope;
}
