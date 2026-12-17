import {
  CreateBucketCommand,
  DeleteBucketCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
} from '@aws-sdk/client-s3';
import { setBucketTags } from '../properties/bucket-tags.js';
import { setVersioning } from '../properties/properties-service.js';
import { type TagMap, toBucketArn } from '../s3-common.js';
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
  versioning?: boolean;
  objectLock?: boolean;
  tags?: TagMap;
}

function noSuchBucketError(bucket: string): Error {
  return Object.assign(new Error(`The bucket ${bucket} does not exist.`), {
    name: 'NoSuchBucket',
    $metadata: { httpStatusCode: 404 },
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
  const bucket = (await listBuckets(context)).find((candidate) => candidate.name === name);
  if (!bucket) throw noSuchBucketError(name);
  return bucket;
}

export async function createBucket(context: S3Context, input: CreateBucketInput): Promise<void> {
  await context.s3().send(
    new CreateBucketCommand({
      Bucket: input.name,
      ObjectLockEnabledForBucket: input.objectLock || undefined,
    }),
  );
  if (input.versioning) await setVersioning(context, input.name, true);
  if (input.tags && Object.keys(input.tags).length > 0) {
    await setBucketTags(context, input.name, input.tags);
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
