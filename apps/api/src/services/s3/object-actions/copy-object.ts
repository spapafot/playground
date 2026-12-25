import {
  CopyObjectCommand,
  type CopyObjectCommandInput,
  type HeadObjectCommandOutput,
  type StorageClass,
} from '@aws-sdk/client-s3';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import { getObjectAcl, setObjectAcl } from '../objects/object-acl.js';
import { headObject, toEncryption, toSystemMetadata } from '../objects/object-details.js';
import type { ObjectRef } from '../objects/object-ref.js';
import type { AclGrant } from '../s3-acl.js';
import { isAwsError } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { isDirectoryBucketName } from '../shared/directory-bucket-name.js';
import {
  type EncryptionInput,
  type MetadataInput,
  toEncryptionParams,
  toMetadataParams,
} from '../s3-object-settings.js';

const ACLS_DISABLED_ERROR = 'AccessControlListNotSupported';
const DIRECTORY_STORAGE_CLASS = 'EXPRESS_ONEZONE';
const DEFAULT_STORAGE_CLASS = 'STANDARD';

export interface CopyChanges {
  storageClass?: StorageClass;
  /** Null takes the default encryption of the destination bucket. */
  encryption?: EncryptionInput | null;
  /** Receives the object's current metadata and returns what replaces it. */
  changeMetadata?: (current: MetadataInput) => MetadataInput;
}

/** For messages. */
export function toS3Uri({ bucket, key }: ObjectRef): string {
  return `s3://${bucket}/${key}`;
}

function toCopySource({ bucket, key, versionId }: ObjectRef): string {
  const path = `${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  return versionId ? `${path}?versionId=${encodeURIComponent(versionId)}` : path;
}

/**
 * Every grant when someone beside the owner has one; a copy would lose them. Directory buckets
 * have no ACLs, so there is nothing to read or to carry over.
 */
async function getSharedGrants(
  context: S3Context,
  source: ObjectRef,
  destinationBucket: string,
): Promise<AclGrant[] | null> {
  if (isDirectoryBucketName(source.bucket) || isDirectoryBucketName(destinationBucket)) {
    return null;
  }
  const { grants } = await getObjectAcl(context, source);
  return grants.some((grant) => grant.grantee !== 'owner') ? grants : null;
}

/**
 * A directory bucket has a storage class of its own, which no other bucket accepts: it takes no
 * storage class, and its objects get Standard elsewhere.
 */
function toCopyStorageClass(
  destinationBucket: string,
  storageClass: StorageClass | undefined,
): StorageClass | undefined {
  if (isDirectoryBucketName(destinationBucket)) return undefined;
  return !storageClass || storageClass === DIRECTORY_STORAGE_CLASS
    ? DEFAULT_STORAGE_CLASS
    : storageClass;
}

/**
 * A directory bucket takes only an empty tag set from a copy, and S3 copies the source's tags
 * unless told otherwise. Without a Tagging value, REPLACE writes no tags.
 */
function toTaggingParams(destinationBucket: string): Partial<CopyObjectCommandInput> {
  return isDirectoryBucketName(destinationBucket) ? { TaggingDirective: 'REPLACE' } : {};
}

function buildMetadataParams(
  head: HeadObjectCommandOutput,
  changes: CopyChanges,
): Partial<CopyObjectCommandInput> {
  if (!changes.changeMetadata) {
    // S3 copies every other header itself, but never the website redirect
    return { WebsiteRedirectLocation: head.WebsiteRedirectLocation };
  }
  const metadata = changes.changeMetadata({
    system: toSystemMetadata(head),
    user: head.Metadata ?? {},
  });
  return { MetadataDirective: 'REPLACE', ...toMetadataParams(metadata) };
}

/** A copy that S3 has written. It never takes the ACL along, so its shared grants are still open. */
export interface WrittenCopy {
  object: ObjectRef;
  sharedGrants: AclGrant[] | null;
}

/** Writes the copy with the settings that S3 would not carry over itself, all but the ACL. */
export async function writeCopy(
  context: S3Context,
  source: ObjectRef,
  destination: ObjectRef,
  changes: CopyChanges = {},
): Promise<WrittenCopy> {
  const [head, sharedGrants] = await Promise.all([
    headObject(context, source),
    getSharedGrants(context, source, destination.bucket),
  ]);
  const encryption = changes.encryption === undefined ? toEncryption(head) : changes.encryption;
  const { bucket, key } = destination;

  const { VersionId } = await context.s3().send(
    new CopyObjectCommand({
      Bucket: bucket,
      Key: key,
      CopySource: toCopySource(source),
      StorageClass: toCopyStorageClass(bucket, changes.storageClass ?? head.StorageClass),
      ...(encryption && toEncryptionParams(encryption, bucket)),
      ...buildMetadataParams(head, changes),
      ...toTaggingParams(bucket),
    }),
  );
  return { object: { bucket, key, versionId: VersionId }, sharedGrants };
}

export async function setSharedGrants(
  context: S3Context,
  { object: { bucket, key }, sharedGrants }: WrittenCopy,
): Promise<void> {
  if (!sharedGrants) return;
  try {
    await setObjectAcl(context, { bucket, key }, sharedGrants);
  } catch (error) {
    // The destination bucket has ACLs disabled, so its policies decide instead
    if (!isAwsError(error, ACLS_DISABLED_ERROR)) throw error;
  }
}

/**
 * Copies an object with its settings. S3 itself carries over only metadata and tags: without the
 * extra parameters the copy would get the Standard storage class, the bucket's default encryption
 * and a private ACL. Copying an object onto itself is also how S3 changes these settings.
 */
export async function copyObjectWithSettings(
  context: S3Context,
  source: ObjectRef,
  destination: ObjectRef,
  changes: CopyChanges = {},
): Promise<void> {
  const copy = await writeCopy(context, source, destination, changes);
  // The object that was there is gone, so this can't be taken back
  await afterFinalStep(
    `The object was saved without the grants of its access control list, so set them again on ${toS3Uri(copy.object)}.`,
    () => setSharedGrants(context, copy),
  );
}

/** Copies an object the way S3 does by default: with its metadata and tags only, where they fit. */
export async function copyObjectPlain(
  context: S3Context,
  source: ObjectRef,
  destination: ObjectRef,
): Promise<void> {
  await context.s3().send(
    new CopyObjectCommand({
      Bucket: destination.bucket,
      Key: destination.key,
      CopySource: toCopySource(source),
      ...toTaggingParams(destination.bucket),
    }),
  );
}
