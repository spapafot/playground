import {
  type BucketNamespace,
  CreateBucketCommand,
  DeleteBucketCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
  type ObjectOwnership,
} from '@aws-sdk/client-s3';
import {
  type PublicAccessBlock,
  setPublicAccessBlock,
} from '../permissions/permissions-service.js';
import { setBucketTags } from '../properties/bucket-tags.js';
import { type BucketEncryptionInput, setEncryption } from '../properties/encryption.js';
import { setVersioning } from '../properties/properties-service.js';
import { findDirectoryBucket } from '../directory-buckets/directory-bucket-list.js';
import { type TagMap, toBucketArn } from '../s3-common.js';
import { isDirectoryBucketName } from '../shared/directory-bucket-name.js';
import { deleteIdentifiers, type DeleteResult } from '../objects/objects-service.js';
import type { S3Context } from '../s3-context.js';

export interface BucketSummary {
  name: string;
  region: string;
  creationDate: string | null;
  arn: string;
}

export interface CreateBucketInput {
  name: string;
  /** "account-regional" needs a name that ends with the account, the Region and "-an". */
  namespace?: BucketNamespace;
  ownership?: ObjectOwnership;
  publicAccessBlock?: PublicAccessBlock;
  versioning?: boolean;
  objectLock?: boolean;
  encryption?: Omit<BucketEncryptionInput, 'isSseCBlocked'>;
  tags?: TagMap;
}

function noSuchBucketError(bucket: string): Error {
  return Object.assign(new Error(`The bucket ${bucket} does not exist.`), {
    name: 'NoSuchBucket',
    $metadata: { httpStatusCode: 404 },
  });
}

/**
 * In us-east-1 S3 answers with success when the caller owns the bucket already, and the settings
 * of the form would then replace those of the existing bucket.
 */
function bucketAlreadyOwnedError(bucket: string): Error {
  return Object.assign(new Error(`You already own a bucket with the name ${bucket}.`), {
    name: 'BucketAlreadyOwnedByYou',
    $metadata: { httpStatusCode: 409 },
  });
}

export async function listBuckets(context: S3Context): Promise<BucketSummary[]> {
  const response = await context.s3().send(new ListBucketsCommand({}));
  return (response.Buckets ?? []).flatMap((bucket) =>
    bucket.Name
      ? [
          {
            name: bucket.Name,
            region: bucket.BucketRegion ?? context.region,
            creationDate: bucket.CreationDate?.toISOString() ?? null,
            arn: toBucketArn(bucket.Name),
          },
        ]
      : [],
  );
}

export async function getBucket(context: S3Context, name: string): Promise<BucketSummary> {
  // The object pages also serve directory buckets, which ListBuckets leaves out
  if (isDirectoryBucketName(name)) {
    const { arn, region, creationDate } = await findDirectoryBucket(
      context.s3(),
      context.region,
      name,
    );
    return { name, region, creationDate, arn };
  }
  const bucket = (await listBuckets(context)).find((candidate) => candidate.name === name);
  if (!bucket) throw noSuchBucketError(name);
  return bucket;
}

async function applyInitialSettings(context: S3Context, input: CreateBucketInput): Promise<void> {
  const { name, publicAccessBlock, versioning, encryption, tags } = input;
  if (publicAccessBlock) await setPublicAccessBlock(context, name, publicAccessBlock);
  if (versioning) await setVersioning(context, name, true);
  if (encryption) {
    // Refusing customer-provided keys is the default of a new bucket
    await setEncryption(context, name, { ...encryption, isSseCBlocked: true });
  }
  if (tags && Object.keys(tags).length > 0) await setBucketTags(context, name, { tags });
}

/** Creates the bucket with all of its settings, or not at all. */
export async function createBucket(context: S3Context, input: CreateBucketInput): Promise<void> {
  const buckets = await listBuckets(context);
  if (buckets.some((bucket) => bucket.name === input.name)) {
    throw bucketAlreadyOwnedError(input.name);
  }
  await context.s3().send(
    new CreateBucketCommand({
      Bucket: input.name,
      BucketNamespace: input.namespace,
      ObjectOwnership: input.ownership,
      ObjectLockEnabledForBucket: input.objectLock || undefined,
    }),
  );
  try {
    await applyInitialSettings(context, input);
  } catch (error) {
    // The failed setting is what the user has to know about, not a failed clean-up
    await deleteBucket(context, input.name).catch(() => undefined);
    throw error;
  }
}

export async function deleteBucket(context: S3Context, name: string): Promise<void> {
  await context.s3().send(new DeleteBucketCommand({ Bucket: name }));
}

/**
 * Removes every object version and delete marker. A plain delete in a versioned bucket only
 * adds delete markers, which would leave the bucket impossible to delete.
 */
export async function emptyBucket(context: S3Context, bucket: string): Promise<DeleteResult> {
  const result: DeleteResult = { deletedCount: 0, failed: [] };
  let keyMarker: string | undefined;
  let versionIdMarker: string | undefined;
  do {
    const page = await context.s3().send(
      new ListObjectVersionsCommand({
        Bucket: bucket,
        KeyMarker: keyMarker,
        VersionIdMarker: versionIdMarker,
      }),
    );
    const versions = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])].flatMap((version) =>
      version.Key ? [{ Key: version.Key, VersionId: version.VersionId }] : [],
    );
    const { failed } = await deleteIdentifiers(context, bucket, versions);
    result.failed.push(...failed);
    // Delete markers are bookkeeping, not objects the user stored
    result.deletedCount += (page.Versions?.length ?? 0) - failed.length;
    keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
    versionIdMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined;
  } while (keyMarker);
  return result;
}
