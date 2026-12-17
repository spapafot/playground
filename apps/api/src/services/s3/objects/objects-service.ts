import type { Readable } from 'node:stream';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  GetObjectTaggingCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { fromTagSet, type TagMap } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

const FOLDER_DELIMITER = '/';
const DEFAULT_PAGE_SIZE = 300;
// DeleteObjects accepts at most 1000 keys per call
const DELETE_BATCH_SIZE = 1000;

export interface ObjectSummary {
  key: string;
  size: number;
  lastModified: string | null;
  etag: string | null;
  storageClass: string | null;
}

export interface ObjectListing {
  folders: { prefix: string }[];
  objects: ObjectSummary[];
  nextContinuationToken: string | null;
}

export interface ObjectMetadata {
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
  serverSideEncryption: string | null;
  owner: string | null;
}

export interface ObjectDownload {
  body: ReadableStream;
  contentType: string | null;
  contentLength: number | null;
}

export async function listObjects(
  context: S3Context,
  bucket: string,
  prefix: string,
  continuationToken?: string,
): Promise<ObjectListing> {
  const response = await context.s3().send(
    new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      Delimiter: FOLDER_DELIMITER,
      ContinuationToken: continuationToken,
      MaxKeys: DEFAULT_PAGE_SIZE,
    }),
  );

  return {
    folders: (response.CommonPrefixes ?? []).flatMap((entry) =>
      entry.Prefix ? [{ prefix: entry.Prefix }] : [],
    ),
    objects: (response.Contents ?? [])
      // A "folder" created in the console is a zero-byte object named like the prefix itself
      .filter((object) => object.Key !== undefined && object.Key !== prefix)
      .map((object) => ({
        key: object.Key as string,
        size: object.Size ?? 0,
        lastModified: object.LastModified?.toISOString() ?? null,
        etag: object.ETag ?? null,
        storageClass: object.StorageClass ?? null,
      })),
    nextContinuationToken: response.NextContinuationToken ?? null,
  };
}

async function getObjectTags(context: S3Context, bucket: string, key: string): Promise<TagMap> {
  try {
    const response = await context
      .s3()
      .send(new GetObjectTaggingCommand({ Bucket: bucket, Key: key }));
    return fromTagSet(response.TagSet);
  } catch {
    // Tags are a secondary detail of the object page; the object itself must still load
    return {};
  }
}

export async function getObjectMetadata(
  context: S3Context,
  bucket: string,
  key: string,
): Promise<ObjectMetadata> {
  const [response, tags] = await Promise.all([
    context.s3().send(new HeadObjectCommand({ Bucket: bucket, Key: key })),
    getObjectTags(context, bucket, key),
  ]);

  const systemMetadata: Record<string, string> = {};
  const systemHeaders: [string, string | undefined][] = [
    ['Cache-Control', response.CacheControl],
    ['Content-Disposition', response.ContentDisposition],
    ['Content-Encoding', response.ContentEncoding],
    ['Content-Language', response.ContentLanguage],
    ['Content-Type', response.ContentType],
  ];
  for (const [header, value] of systemHeaders) {
    if (value) systemMetadata[header] = value;
  }

  return {
    key,
    size: response.ContentLength ?? 0,
    contentType: response.ContentType ?? null,
    lastModified: response.LastModified?.toISOString() ?? null,
    etag: response.ETag ?? null,
    storageClass: response.StorageClass ?? null,
    versionId: response.VersionId ?? null,
    metadata: response.Metadata ?? {},
    systemMetadata,
    tags,
    serverSideEncryption: response.ServerSideEncryption ?? null,
    // HeadObject does not return the owner; the emulator has a single account anyway
    owner: null,
  };
}

export async function downloadObject(
  context: S3Context,
  bucket: string,
  key: string,
): Promise<ObjectDownload> {
  const response = await context.s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!response.Body) throw new Error(`Object ${key} has no content.`);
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

async function deleteKeys(context: S3Context, bucket: string, keys: string[]): Promise<void> {
  for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
    const batch = keys.slice(start, start + DELETE_BATCH_SIZE);
    await context.s3().send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: batch.map((key) => ({ Key: key })), Quiet: true },
      }),
    );
  }
}

/** Deletes every object whose key starts with the prefix. */
async function deleteByPrefix(context: S3Context, bucket: string, prefix: string): Promise<number> {
  let deletedCount = 0;
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix || undefined,
        ContinuationToken: continuationToken,
      }),
    );
    const keys = (page.Contents ?? []).flatMap((object) => (object.Key ? [object.Key] : []));
    if (keys.length > 0) await deleteKeys(context, bucket, keys);
    deletedCount += keys.length;
    continuationToken = page.NextContinuationToken;
  } while (continuationToken);
  return deletedCount;
}

export async function deleteObjects(
  context: S3Context,
  bucket: string,
  keys: string[],
  prefixes: string[] = [],
): Promise<number> {
  await deleteKeys(context, bucket, keys);
  let deletedCount = keys.length;
  for (const prefix of prefixes) {
    deletedCount += await deleteByPrefix(context, bucket, prefix);
  }
  return deletedCount;
}
