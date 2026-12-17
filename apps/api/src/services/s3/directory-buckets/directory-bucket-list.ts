import { ListDirectoryBucketsCommand, type Bucket, type S3Client } from '@aws-sdk/client-s3';
import { zoneIdOf } from '../shared/directory-bucket-name.js';
import { collectPages, notFound, toIso } from '../shared/s3-area-common.js';

export interface DirectoryBucketSummary {
  name: string;
  arn: string;
  region: string;
  /** For example "use1-az4". */
  availabilityZoneId: string;
  creationDate: string | null;
}

function toSummary(bucket: Bucket, defaultRegion: string): DirectoryBucketSummary {
  const name = bucket.Name ?? '';
  return {
    name,
    arn: bucket.BucketArn ?? '',
    region: bucket.BucketRegion ?? defaultRegion,
    availabilityZoneId: zoneIdOf(name),
    creationDate: toIso(bucket.CreationDate),
  };
}

export async function listDirectoryBuckets(
  client: S3Client,
  defaultRegion: string,
): Promise<DirectoryBucketSummary[]> {
  const buckets = await collectPages(async (ContinuationToken) => {
    const page = await client.send(new ListDirectoryBucketsCommand({ ContinuationToken }));
    return { items: page.Buckets, nextToken: page.ContinuationToken };
  });
  return buckets.map((bucket) => toSummary(bucket, defaultRegion));
}

export async function findDirectoryBucket(
  client: S3Client,
  defaultRegion: string,
  name: string,
): Promise<DirectoryBucketSummary> {
  const buckets = await listDirectoryBuckets(client, defaultRegion);
  const bucket = buckets.find((candidate) => candidate.name === name);
  if (!bucket) throw notFound('NoSuchBucket', `The bucket ${name} does not exist.`);
  return bucket;
}
