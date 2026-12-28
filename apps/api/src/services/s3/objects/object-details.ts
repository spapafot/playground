import {
  GetObjectTaggingCommand,
  HeadObjectCommand,
  type HeadObjectCommandOutput,
} from '@aws-sdk/client-s3';
import { fromTagSet, type TagMap } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { getObjectAcl } from './object-acl.js';
import type { ObjectRestore } from './object-listing.js';
import { type ObjectRef, toSdkRef } from './object-ref.js';

export interface ObjectEncryption {
  type: string;
  kmsKeyId: string | null;
  bucketKeyEnabled: boolean;
}

export interface ObjectChecksum {
  algorithm: string;
  type: string | null;
  value: string;
}

export interface ObjectRetention {
  mode: 'GOVERNANCE' | 'COMPLIANCE';
  retainUntil: string;
}

export interface ObjectDetails {
  key: string;
  size: number;
  contentType: string | null;
  lastModified: string | null;
  etag: string | null;
  storageClass: string | null;
  versionId: string | null;
  metadata: Record<string, string>;
  systemMetadata: Record<string, string>;
  tags: TagMap;
  encryption: ObjectEncryption | null;
  checksum: ObjectChecksum | null;
  /** Canonical user ID. */
  owner: string | null;
  /** The state of the temporary copy of an archived object. */
  restore: ObjectRestore | null;
  replicationStatus: string | null;
  /** When a lifecycle rule would delete the object. */
  expiration: { date: string; ruleName: string } | null;
  legalHold: boolean;
  retention: ObjectRetention | null;
}

async function getObjectTags(context: S3Context, object: ObjectRef): Promise<TagMap> {
  try {
    const response = await context.s3().send(new GetObjectTaggingCommand(toSdkRef(object)));
    return fromTagSet(response.TagSet);
  } catch {
    // Tags are a secondary detail of the object page; the object itself must still load
    return {};
  }
}

async function getOwner(context: S3Context, object: ObjectRef): Promise<string | null> {
  try {
    return (await getObjectAcl(context, object)).ownerId;
  } catch {
    return null;
  }
}

/** The headers the console lists as system-defined metadata, by the name they are sent under. */
export function toSystemMetadata(head: HeadObjectCommandOutput): Record<string, string> {
  const headers: [string, string | undefined][] = [
    ['Cache-Control', head.CacheControl],
    ['Content-Disposition', head.ContentDisposition],
    ['Content-Encoding', head.ContentEncoding],
    ['Content-Language', head.ContentLanguage],
    ['Content-Type', head.ContentType],
    ['Expires', head.ExpiresString],
    ['x-amz-website-redirect-location', head.WebsiteRedirectLocation],
  ];
  return Object.fromEntries(
    headers.flatMap(([header, value]) => (value ? [[header, value] as const] : [])),
  );
}

export function toEncryption(head: HeadObjectCommandOutput): ObjectEncryption | null {
  if (!head.ServerSideEncryption) return null;
  return {
    type: head.ServerSideEncryption,
    kmsKeyId: head.SSEKMSKeyId ?? null,
    bucketKeyEnabled: head.BucketKeyEnabled ?? false,
  };
}

function toChecksum(head: HeadObjectCommandOutput): ObjectChecksum | null {
  const values: [string, string | undefined][] = [
    ['CRC32', head.ChecksumCRC32],
    ['CRC32C', head.ChecksumCRC32C],
    ['CRC64NVME', head.ChecksumCRC64NVME],
    ['SHA1', head.ChecksumSHA1],
    ['SHA256', head.ChecksumSHA256],
  ];
  for (const [algorithm, value] of values) {
    if (value) return { algorithm, type: head.ChecksumType ?? null, value };
  }
  return null;
}

/** Reads one quoted member of a header such as expiry-date="...", rule-id="...". */
function readHeaderMember(header: string, name: string): string | null {
  return new RegExp(`${name}="([^"]*)"`).exec(header)?.[1] ?? null;
}

function toIsoDate(httpDate: string | null): string | null {
  return httpDate ? new Date(httpDate).toISOString() : null;
}

function toRestore(header: string | undefined): ObjectDetails['restore'] {
  if (!header) return null;
  return {
    isOngoing: readHeaderMember(header, 'ongoing-request') === 'true',
    expiresAt: toIsoDate(readHeaderMember(header, 'expiry-date')),
  };
}

function toExpiration(header: string | undefined): ObjectDetails['expiration'] {
  const date = toIsoDate(readHeaderMember(header ?? '', 'expiry-date'));
  // The rule name is URL-encoded, so it can't break the quotes of the header
  const ruleName = decodeURIComponent(readHeaderMember(header ?? '', 'rule-id') ?? '');
  return date ? { date, ruleName } : null;
}

export function toRetention(head: HeadObjectCommandOutput): ObjectRetention | null {
  if (!head.ObjectLockMode || !head.ObjectLockRetainUntilDate) return null;
  return {
    mode: head.ObjectLockMode,
    retainUntil: head.ObjectLockRetainUntilDate.toISOString(),
  };
}

export function headObject(
  context: S3Context,
  object: ObjectRef,
): Promise<HeadObjectCommandOutput> {
  return context.s3().send(new HeadObjectCommand({ ...toSdkRef(object), ChecksumMode: 'ENABLED' }));
}

export async function getObjectDetails(
  context: S3Context,
  object: ObjectRef,
): Promise<ObjectDetails> {
  const [head, tags, owner] = await Promise.all([
    headObject(context, object),
    getObjectTags(context, object),
    getOwner(context, object),
  ]);

  return {
    key: object.key,
    size: head.ContentLength ?? 0,
    contentType: head.ContentType ?? null,
    lastModified: head.LastModified?.toISOString() ?? null,
    etag: head.ETag ?? null,
    storageClass: head.StorageClass ?? null,
    versionId: head.VersionId ?? null,
    metadata: head.Metadata ?? {},
    systemMetadata: toSystemMetadata(head),
    tags,
    encryption: toEncryption(head),
    checksum: toChecksum(head),
    owner,
    restore: toRestore(head.Restore),
    replicationStatus: head.ReplicationStatus ?? null,
    expiration: toExpiration(head.Expiration),
    legalHold: head.ObjectLockLegalHoldStatus === 'ON',
    retention: toRetention(head),
  };
}
