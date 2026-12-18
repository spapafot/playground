import {
  CopyObjectCommand,
  type CopyObjectCommandInput,
  type HeadObjectCommandOutput,
  type StorageClass,
} from '@aws-sdk/client-s3';
import { getObjectAcl, setObjectAcl } from '../objects/object-acl.js';
import { headObject, toEncryption, toSystemMetadata } from '../objects/object-details.js';
import type { ObjectRef } from '../objects/object-ref.js';
import type { AclGrant } from '../s3-acl.js';
import { isAwsError } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import {
  type EncryptionInput,
  type MetadataInput,
  toEncryptionParams,
  toMetadataParams,
} from '../s3-object-settings.js';

const ACLS_DISABLED_ERROR = 'AccessControlListNotSupported';

export interface CopyChanges {
  storageClass?: StorageClass;
  /** Null takes the default encryption of the destination bucket. */
  encryption?: EncryptionInput | null;
  /** Receives the object's current metadata and returns what replaces it. */
  changeMetadata?: (current: MetadataInput) => MetadataInput;
}

function toCopySource({ bucket, key, versionId }: ObjectRef): string {
  const path = `${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  return versionId ? `${path}?versionId=${encodeURIComponent(versionId)}` : path;
}

/** Every grant when someone beside the owner has one; a copy would lose them. */
async function getSharedGrants(context: S3Context, object: ObjectRef): Promise<AclGrant[] | null> {
  const { grants } = await getObjectAcl(context, object);
  return grants.some((grant) => grant.grantee !== 'owner') ? grants : null;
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
  const [head, sharedGrants] = await Promise.all([
    headObject(context, source),
    getSharedGrants(context, source),
  ]);
  const encryption = changes.encryption === undefined ? toEncryption(head) : changes.encryption;

  await context.s3().send(
    new CopyObjectCommand({
      Bucket: destination.bucket,
      Key: destination.key,
      CopySource: toCopySource(source),
      StorageClass: changes.storageClass ?? head.StorageClass ?? 'STANDARD',
      ...(encryption && toEncryptionParams(encryption)),
      ...buildMetadataParams(head, changes),
    }),
  );

  if (!sharedGrants) return;
  try {
    const { bucket, key } = destination;
    await setObjectAcl(context, { bucket, key }, sharedGrants);
  } catch (error) {
    // The destination bucket has ACLs disabled, so its policies decide instead
    if (!isAwsError(error, ACLS_DISABLED_ERROR)) throw error;
  }
}

/** Copies an object the way S3 does by default: with its metadata and tags only. */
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
    }),
  );
}
