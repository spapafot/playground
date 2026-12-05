import type { Readable } from 'node:stream';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  type ListObjectsV2CommandOutput,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import type { LightsailContext } from '../lightsail-context.js';

// A Lightsail bucket's objects live in the emulator's S3 store under the bucket's name
const FOLDER_DELIMITER = '/';
// DeleteObjects takes at most 1,000 keys per call
const DELETE_BATCH_SIZE = 1000;
// One folder of a local bucket rarely holds more; the listing says when it stops early
const MAX_LIST_PAGES = 10;

export interface BucketFolder {
  /** The full prefix, ending in "/": "photos/2026/". */
  prefix: string;
  /** The last segment without the slash: "2026". */
  name: string;
}

export interface BucketObject {
  key: string;
  /** The key after the listed prefix. */
  name: string;
  size: number;
  lastModified: string | null;
}

export interface BucketObjectListing {
  prefix: string;
  folders: BucketFolder[];
  objects: BucketObject[];
  /** True when the folder holds more entries than one listing reads. */
  isTruncated: boolean;
}

export interface BucketObjectDownload {
  body: ReadableStream;
  contentType: string | null;
  contentLength: number | null;
}

function folderName(prefix: string, parentPrefix: string): string {
  return prefix.slice(parentPrefix.length).replace(/\/$/, '');
}

/** ListObjectsV2 pages read with a "/" delimiter, as the folders and objects of one prefix. */
export function toBucketObjectListing(
  pages: readonly ListObjectsV2CommandOutput[],
  prefix: string,
): BucketObjectListing {
  const folders = pages.flatMap((page) =>
    (page.CommonPrefixes ?? []).flatMap((entry) =>
      entry.Prefix ? [{ prefix: entry.Prefix, name: folderName(entry.Prefix, prefix) }] : [],
    ),
  );
  const objects = pages.flatMap((page) =>
    (page.Contents ?? [])
      // A folder is a zero-byte object named like the prefix itself
      .filter((object) => object.Key !== undefined && object.Key !== prefix)
      .map((object) => {
        const key = object.Key ?? '';
        return {
          key,
          name: key.slice(prefix.length),
          size: object.Size ?? 0,
          lastModified: object.LastModified?.toISOString() ?? null,
        };
      }),
  );
  const lastPage = pages[pages.length - 1];
  return { prefix, folders, objects, isTruncated: lastPage?.IsTruncated === true };
}

export async function listBucketObjects(
  context: LightsailContext,
  bucketName: string,
  prefix: string,
): Promise<BucketObjectListing> {
  const pages: ListObjectsV2CommandOutput[] = [];
  let continuationToken: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
    const output = await context.s3().send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: prefix || undefined,
        Delimiter: FOLDER_DELIMITER,
        ContinuationToken: continuationToken,
      }),
    );
    pages.push(output);
    continuationToken = output.IsTruncated ? output.NextContinuationToken : undefined;
    if (!continuationToken) break;
  }
  return toBucketObjectListing(pages, prefix);
}

/** Upload switches to multipart for large bodies, so a file is never buffered whole. */
export async function uploadBucketObject(
  context: LightsailContext,
  bucketName: string,
  key: string,
  body: Readable | Uint8Array,
  contentType: string | undefined,
): Promise<void> {
  const upload = new Upload({
    client: context.s3(),
    params: { Bucket: bucketName, Key: key, Body: body, ContentType: contentType },
  });
  await upload.done();
}

/** A folder is a zero-byte object whose key ends in "/". */
export async function createBucketFolder(
  context: LightsailContext,
  bucketName: string,
  folderKey: string,
): Promise<void> {
  await context
    .s3()
    .send(new PutObjectCommand({ Bucket: bucketName, Key: folderKey, Body: new Uint8Array() }));
}

export async function downloadBucketObject(
  context: LightsailContext,
  bucketName: string,
  key: string,
): Promise<BucketObjectDownload> {
  const output = await context.s3().send(new GetObjectCommand({ Bucket: bucketName, Key: key }));
  if (!output.Body) throw new Error(`The object ${key} has no content.`);
  return {
    body: output.Body.transformToWebStream(),
    contentType: output.ContentType ?? null,
    contentLength: output.ContentLength ?? null,
  };
}

async function deleteKeys(
  context: LightsailContext,
  bucketName: string,
  keys: readonly string[],
): Promise<void> {
  for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
    const batch = keys.slice(start, start + DELETE_BATCH_SIZE);
    await context.s3().send(
      new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: { Objects: batch.map((key) => ({ Key: key })), Quiet: true },
      }),
    );
  }
}

async function deleteByPrefix(
  context: LightsailContext,
  bucketName: string,
  prefix: string,
): Promise<number> {
  let deletedCount = 0;
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );
    const keys = (page.Contents ?? []).flatMap((object) => (object.Key ? [object.Key] : []));
    if (keys.length > 0) await deleteKeys(context, bucketName, keys);
    deletedCount += keys.length;
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
  return deletedCount;
}

/**
 * Deletes the objects and everything under the folder prefixes. In a versioned bucket this adds
 * delete markers and keeps the versions, as S3 does.
 */
export async function deleteBucketObjects(
  context: LightsailContext,
  bucketName: string,
  keys: readonly string[],
  prefixes: readonly string[],
): Promise<number> {
  await deleteKeys(context, bucketName, keys);
  let deletedCount = keys.length;
  for (const prefix of prefixes) {
    deletedCount += await deleteByPrefix(context, bucketName, prefix);
  }
  return deletedCount;
}
