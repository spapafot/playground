import type { Readable } from 'node:stream';
import { DeleteObjectsCommand, GetObjectCommand, type ObjectIdentifier } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import type { S3Context } from '../s3-context.js';
import { listKeysUnder } from './object-listing.js';
import { type ObjectRef, toSdkRef } from './object-ref.js';

// DeleteObjects accepts at most 1000 keys per call
const DELETE_BATCH_SIZE = 1000;

export interface ObjectDownload {
  body: ReadableStream;
  contentType: string | null;
  contentLength: number | null;
}

export interface DeleteFailure {
  key: string;
  versionId: string | null;
  message: string;
}

export interface DeleteResult {
  deletedCount: number;
  failed: DeleteFailure[];
}

export interface DeleteObjectsInput {
  /** On a versioned bucket a key without a version gets a delete marker. */
  keys: string[];
  versions: { key: string; versionId: string }[];
  prefixes: string[];
}

export async function downloadObject(
  context: S3Context,
  object: ObjectRef,
): Promise<ObjectDownload> {
  const response = await context.s3().send(new GetObjectCommand(toSdkRef(object)));
  if (!response.Body) throw new Error(`Object ${object.key} has no content.`);
  return {
    body: response.Body.transformToWebStream(),
    contentType: response.ContentType ?? null,
    contentLength: response.ContentLength ?? null,
  };
}

export async function uploadObject(
  context: S3Context,
  bucket: string,
  key: string,
  body: Readable | Uint8Array,
  contentType?: string,
): Promise<void> {
  // Upload switches to multipart for large bodies, so files are never buffered whole
  const upload = new Upload({
    client: context.s3(),
    params: { Bucket: bucket, Key: key, Body: body, ContentType: contentType },
  });
  await upload.done();
}

/**
 * Deletes in batches. S3 answers with success even when it kept some of the objects, for example
 * versions protected by Object Lock, so those are read from the answer.
 */
export async function deleteIdentifiers(
  context: S3Context,
  bucket: string,
  objects: ObjectIdentifier[],
): Promise<DeleteResult> {
  const failed: DeleteFailure[] = [];
  for (let start = 0; start < objects.length; start += DELETE_BATCH_SIZE) {
    const response = await context.s3().send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: objects.slice(start, start + DELETE_BATCH_SIZE), Quiet: true },
      }),
    );
    for (const error of response.Errors ?? []) {
      failed.push({
        key: error.Key ?? '',
        versionId: error.VersionId ?? null,
        message: error.Message ?? error.Code ?? 'The object was not deleted.',
      });
    }
  }
  return { deletedCount: objects.length - failed.length, failed };
}

/** Deletes keys, versions and everything whose key starts with one of the prefixes. */
export async function deleteObjects(
  context: S3Context,
  bucket: string,
  { keys, versions, prefixes }: DeleteObjectsInput,
): Promise<DeleteResult> {
  const keysUnderPrefixes: string[] = [];
  for (const prefix of prefixes) {
    const objects = await listKeysUnder(context, bucket, prefix);
    keysUnderPrefixes.push(...objects.map((object) => object.key));
  }
  return deleteIdentifiers(context, bucket, [
    ...[...keys, ...keysUnderPrefixes].map((key) => ({ Key: key })),
    ...versions.map(({ key, versionId }) => ({ Key: key, VersionId: versionId })),
  ]);
}
