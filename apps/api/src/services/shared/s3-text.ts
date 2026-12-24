import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';

const MISSING_OBJECT_ERRORS = new Set(['NoSuchKey', 'NoSuchBucket', 'NotFound']);
/** S3 answers the second one for a text that cannot be a version ID. */
const MISSING_VERSION_ERRORS = new Set(['NoSuchVersion', 'InvalidArgument']);
/** The version of an object that was stored while its bucket kept no versions. */
const NULL_VERSION = 'null';

export interface S3ObjectLocation {
  bucket: string;
  key: string;
  versionId?: string;
}

export type S3TextResult =
  | {
      status: 'ok';
      text: string;
      /** The version that was read, so a later reader can be given the same bytes. */
      versionId?: string;
    }
  | { status: 'missing' }
  | { status: 'missing-version' }
  | { status: 'too-large' };

/** Reads a text object that a user named in a form, up to a size the API can hold in memory. */
export async function readS3Text(
  s3: S3Client,
  { bucket, key, versionId }: S3ObjectLocation,
  maxBytes: number,
): Promise<S3TextResult> {
  try {
    const object = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: key, VersionId: versionId || undefined }),
    );
    if ((object.ContentLength ?? 0) > maxBytes) {
      object.Body?.transformToWebStream()
        .cancel()
        .catch(() => undefined);
      return { status: 'too-large' };
    }
    const readVersion = object.VersionId === NULL_VERSION ? undefined : object.VersionId;
    return {
      status: 'ok',
      text: (await object.Body?.transformToString()) ?? '',
      versionId: readVersion,
    };
  } catch (error) {
    const { name = '' } = error as { name?: string };
    if (MISSING_OBJECT_ERRORS.has(name)) return { status: 'missing' };
    if (versionId && MISSING_VERSION_ERRORS.has(name)) return { status: 'missing-version' };
    throw error;
  }
}
