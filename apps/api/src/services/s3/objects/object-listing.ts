import {
  ListObjectsV2Command,
  ListObjectVersionsCommand,
  type OptionalObjectAttributes,
  type RestoreStatus,
} from '@aws-sdk/client-s3';
import type { S3Context } from '../s3-context.js';
import { isDirectoryBucketName } from '../shared/directory-bucket-name.js';

const FOLDER_DELIMITER = '/';
const DEFAULT_PAGE_SIZE = 300;

/** The temporary copy of an archived object. */
export interface ObjectRestore {
  isOngoing: boolean;
  expiresAt: string | null;
}

export interface ObjectSummary {
  key: string;
  size: number;
  lastModified: string | null;
  etag: string | null;
  storageClass: string | null;
  /** Null for an object that was never restored. */
  restore: ObjectRestore | null;
}

export interface ObjectListing {
  folders: { prefix: string }[];
  objects: ObjectSummary[];
  nextContinuationToken: string | null;
}

export interface ObjectVersion extends ObjectSummary {
  /** "null" for an object written while the bucket was not versioned. */
  versionId: string;
  isLatest: boolean;
  /** A delete marker has no size, entity tag, storage class or restore. */
  isDeleteMarker: boolean;
}

export interface VersionMarker {
  keyMarker: string;
  versionIdMarker: string | null;
}

export interface ObjectVersionListing {
  folders: { prefix: string }[];
  versions: ObjectVersion[];
  nextMarker: VersionMarker | null;
}

function toFolders(commonPrefixes: { Prefix?: string | undefined }[] | undefined) {
  return (commonPrefixes ?? []).flatMap(({ Prefix: prefix }) => (prefix ? [{ prefix }] : []));
}

/** Not for directory buckets: they have no archive classes and don't take the attribute. */
function optionalAttributesOf(bucket: string): OptionalObjectAttributes[] | undefined {
  return isDirectoryBucketName(bucket) ? undefined : ['RestoreStatus'];
}

function toListedRestore(status: RestoreStatus | undefined): ObjectRestore | null {
  if (!status) return null;
  return {
    isOngoing: status.IsRestoreInProgress ?? false,
    expiresAt: status.RestoreExpiryDate?.toISOString() ?? null,
  };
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
      OptionalObjectAttributes: optionalAttributesOf(bucket),
    }),
  );

  return {
    folders: toFolders(response.CommonPrefixes),
    objects: (response.Contents ?? [])
      // A "folder" created in the console is a zero-byte object named like the prefix itself
      .filter((object) => object.Key !== undefined && object.Key !== prefix)
      .map((object) => ({
        key: object.Key as string,
        size: object.Size ?? 0,
        lastModified: object.LastModified?.toISOString() ?? null,
        etag: object.ETag ?? null,
        storageClass: object.StorageClass ?? null,
        restore: toListedRestore(object.RestoreStatus),
      })),
    nextContinuationToken: response.NextContinuationToken ?? null,
  };
}

interface ListVersionsOptions {
  prefix: string;
  /** Without it the listing goes into folders, which finds the versions of a single key. */
  groupsByFolder: boolean;
  marker?: VersionMarker;
}

/** Newest first within a key, as S3 orders them. */
async function listVersionsPage(
  context: S3Context,
  bucket: string,
  { prefix, groupsByFolder, marker }: ListVersionsOptions,
): Promise<ObjectVersionListing> {
  const response = await context.s3().send(
    new ListObjectVersionsCommand({
      Bucket: bucket,
      Prefix: prefix,
      Delimiter: groupsByFolder ? FOLDER_DELIMITER : undefined,
      KeyMarker: marker?.keyMarker,
      VersionIdMarker: marker?.versionIdMarker ?? undefined,
      MaxKeys: DEFAULT_PAGE_SIZE,
      OptionalObjectAttributes: optionalAttributesOf(bucket),
    }),
  );

  const versions: ObjectVersion[] = (response.Versions ?? []).map((version) => ({
    key: version.Key ?? '',
    versionId: version.VersionId ?? 'null',
    isLatest: version.IsLatest ?? false,
    isDeleteMarker: false,
    size: version.Size ?? 0,
    lastModified: version.LastModified?.toISOString() ?? null,
    etag: version.ETag ?? null,
    storageClass: version.StorageClass ?? null,
    restore: toListedRestore(version.RestoreStatus),
  }));
  const deleteMarkers: ObjectVersion[] = (response.DeleteMarkers ?? []).map((marker) => ({
    key: marker.Key ?? '',
    versionId: marker.VersionId ?? 'null',
    isLatest: marker.IsLatest ?? false,
    isDeleteMarker: true,
    size: 0,
    lastModified: marker.LastModified?.toISOString() ?? null,
    etag: null,
    storageClass: null,
    restore: null,
  }));

  return {
    folders: toFolders(response.CommonPrefixes),
    versions: [...versions, ...deleteMarkers].sort(compareVersions),
    nextMarker:
      response.IsTruncated && response.NextKeyMarker
        ? {
            keyMarker: response.NextKeyMarker,
            versionIdMarker: response.NextVersionIdMarker ?? null,
          }
        : null,
  };
}

/** S3 answers with versions and delete markers apart; the latest of a key comes first. */
function compareVersions(first: ObjectVersion, second: ObjectVersion): number {
  if (first.key !== second.key) return first.key < second.key ? -1 : 1;
  if (first.isLatest !== second.isLatest) return first.isLatest ? -1 : 1;
  return (second.lastModified ?? '').localeCompare(first.lastModified ?? '');
}

export function listObjectVersions(
  context: S3Context,
  bucket: string,
  prefix: string,
  marker?: VersionMarker,
): Promise<ObjectVersionListing> {
  return listVersionsPage(context, bucket, { prefix, groupsByFolder: true, marker });
}

/** Every version and delete marker of one object. */
export async function listVersionsOfObject(
  context: S3Context,
  bucket: string,
  key: string,
): Promise<ObjectVersion[]> {
  const versions: ObjectVersion[] = [];
  let marker: VersionMarker | undefined;
  do {
    const page = await listVersionsPage(context, bucket, {
      prefix: key,
      groupsByFolder: false,
      marker,
    });
    const ofKey = page.versions.filter((version) => version.key === key);
    versions.push(...ofKey);
    // The prefix also matches longer keys, and those come after the key itself
    const hasPassedKey = ofKey.length < page.versions.length;
    marker = hasPassedKey ? undefined : (page.nextMarker ?? undefined);
  } while (marker);
  return versions;
}

/** Every key under a prefix, folders included. */
export async function listKeysUnder(
  context: S3Context,
  bucket: string,
  prefix: string,
): Promise<{ key: string; size: number }[]> {
  const objects: { key: string; size: number }[] = [];
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );
    for (const object of page.Contents ?? []) {
      if (object.Key) objects.push({ key: object.Key, size: object.Size ?? 0 });
    }
    continuationToken = page.NextContinuationToken;
  } while (continuationToken);
  return objects;
}
