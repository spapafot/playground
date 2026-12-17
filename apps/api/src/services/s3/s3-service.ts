import { Readable } from 'node:stream';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteBucketTaggingCommand,
  DeleteObjectsCommand,
  GetBucketCorsCommand,
  GetBucketEncryptionCommand,
  GetBucketOwnershipControlsCommand,
  GetBucketPolicyCommand,
  GetBucketTaggingCommand,
  GetBucketVersioningCommand,
  GetObjectCommand,
  GetObjectLockConfigurationCommand,
  GetObjectTaggingCommand,
  GetPublicAccessBlockCommand,
  HeadObjectCommand,
  ListBucketsCommand,
  ListObjectVersionsCommand,
  ListObjectsV2Command,
  PutBucketTaggingCommand,
  PutBucketVersioningCommand,
  type S3Client,
  type Tag,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { toApiError } from '../../emulator/errors.js';
import { findDirectoryBucket } from './directory-buckets/directory-bucket-list.js';
import { isDirectoryBucketName } from './shared/directory-bucket-name.js';

const FOLDER_DELIMITER = '/';
const DEFAULT_PAGE_SIZE = 300;
// DeleteObjects accepts at most 1000 keys per call
const DELETE_BATCH_SIZE = 1000;

// S3 reports "this setting was never configured" as an error rather than an empty response
const NOT_CONFIGURED_ERROR_NAMES = new Set([
  'NoSuchTagSet',
  'ServerSideEncryptionConfigurationNotFoundError',
  'ObjectLockConfigurationNotFoundError',
  'NoSuchPublicAccessBlockConfiguration',
  'NoSuchBucketPolicy',
  'OwnershipControlsNotFoundError',
  'NoSuchCORSConfiguration',
]);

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
  tags?: Record<string, string>;
}

/** One independently loaded part of a page, so one unsupported call does not fail the rest. */
export type Section<Value> =
  { status: 'ok'; value: Value } | { status: 'unsupported' } | { status: 'error'; message: string };

export interface BucketProperties {
  versioning: Section<{
    status: 'Enabled' | 'Suspended' | 'Disabled';
    mfaDelete: 'Enabled' | 'Disabled';
  }>;
  tags: Section<Record<string, string>>;
  encryption: Section<{ type: string; bucketKeyEnabled: boolean } | null>;
  objectLock: Section<{ enabled: boolean }>;
}

export interface BucketPermissions {
  publicAccessBlock: Section<{
    blockPublicAcls: boolean;
    ignorePublicAcls: boolean;
    blockPublicPolicy: boolean;
    restrictPublicBuckets: boolean;
  } | null>;
  policy: Section<string | null>;
  ownership: Section<string | null>;
  cors: Section<string | null>;
}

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
  tags: Record<string, string>;
  serverSideEncryption: string | null;
  owner: string | null;
}

export interface ObjectDownload {
  body: ReadableStream;
  contentType: string | null;
  contentLength: number | null;
}

function tagsToRecord(tagSet: Tag[] | undefined): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const tag of tagSet ?? []) {
    if (tag.Key !== undefined) tags[tag.Key] = tag.Value ?? '';
  }
  return tags;
}

function noSuchBucketError(bucket: string): Error {
  return Object.assign(new Error(`The bucket ${bucket} does not exist.`), {
    name: 'NoSuchBucket',
    $metadata: { httpStatusCode: 404 },
  });
}

export function createS3Service(getClient: () => S3Client, defaultRegion: string) {
  /**
   * Loads one section. A missing bucket still fails the whole request so the page can show
   * "not found" instead of several broken sections.
   */
  async function loadSection<Value>(
    load: () => Promise<Value>,
    notConfiguredValue: Value,
  ): Promise<Section<Value>> {
    try {
      return { status: 'ok', value: await load() };
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'NoSuchBucket' || apiError.code === 'EMULATOR_UNREACHABLE') {
        throw error;
      }
      if (NOT_CONFIGURED_ERROR_NAMES.has(apiError.code)) {
        return { status: 'ok', value: notConfiguredValue };
      }
      if (apiError.code === 'UNSUPPORTED') return { status: 'unsupported' };
      return { status: 'error', message: apiError.message };
    }
  }

  async function listBuckets(): Promise<BucketSummary[]> {
    const response = await getClient().send(new ListBucketsCommand({}));
    return (response.Buckets ?? []).flatMap((bucket) =>
      bucket.Name
        ? [
            {
              name: bucket.Name,
              region: bucket.BucketRegion ?? defaultRegion,
              creationDate: bucket.CreationDate?.toISOString() ?? null,
              arn: `arn:aws:s3:::${bucket.Name}`,
            },
          ]
        : [],
    );
  }

  async function getBucket(name: string): Promise<BucketSummary> {
    // The object pages also serve directory buckets, which ListBuckets leaves out
    if (isDirectoryBucketName(name)) return findDirectoryBucket(getClient(), defaultRegion, name);
    const bucket = (await listBuckets()).find((candidate) => candidate.name === name);
    if (!bucket) throw noSuchBucketError(name);
    return bucket;
  }

  async function setVersioning(bucket: string, enabled: boolean): Promise<void> {
    await getClient().send(
      new PutBucketVersioningCommand({
        Bucket: bucket,
        VersioningConfiguration: { Status: enabled ? 'Enabled' : 'Suspended' },
      }),
    );
  }

  async function setBucketTags(bucket: string, tags: Record<string, string>): Promise<void> {
    const tagSet = Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
    if (tagSet.length === 0) {
      await getClient().send(new DeleteBucketTaggingCommand({ Bucket: bucket }));
      return;
    }
    await getClient().send(
      new PutBucketTaggingCommand({ Bucket: bucket, Tagging: { TagSet: tagSet } }),
    );
  }

  async function createBucket(input: CreateBucketInput): Promise<void> {
    await getClient().send(
      new CreateBucketCommand({
        Bucket: input.name,
        ObjectLockEnabledForBucket: input.objectLock || undefined,
      }),
    );
    if (input.versioning) await setVersioning(input.name, true);
    if (input.tags && Object.keys(input.tags).length > 0) {
      await setBucketTags(input.name, input.tags);
    }
  }

  async function deleteBucket(name: string): Promise<void> {
    await getClient().send(new DeleteBucketCommand({ Bucket: name }));
  }

  async function getBucketProperties(bucket: string): Promise<BucketProperties> {
    const client = getClient();
    const [versioning, tags, encryption, objectLock] = await Promise.all([
      loadSection<BucketProperties['versioning'] extends Section<infer Value> ? Value : never>(
        async () => {
          const response = await client.send(new GetBucketVersioningCommand({ Bucket: bucket }));
          return {
            status: response.Status ?? 'Disabled',
            mfaDelete: response.MFADelete ?? 'Disabled',
          };
        },
        { status: 'Disabled', mfaDelete: 'Disabled' },
      ),
      loadSection(
        async () =>
          tagsToRecord((await client.send(new GetBucketTaggingCommand({ Bucket: bucket }))).TagSet),
        {},
      ),
      loadSection<{ type: string; bucketKeyEnabled: boolean } | null>(async () => {
        const response = await client.send(new GetBucketEncryptionCommand({ Bucket: bucket }));
        const rule = response.ServerSideEncryptionConfiguration?.Rules?.[0];
        const type = rule?.ApplyServerSideEncryptionByDefault?.SSEAlgorithm;
        return type ? { type, bucketKeyEnabled: rule?.BucketKeyEnabled ?? false } : null;
      }, null),
      loadSection(
        async () => {
          const response = await client.send(
            new GetObjectLockConfigurationCommand({ Bucket: bucket }),
          );
          return { enabled: response.ObjectLockConfiguration?.ObjectLockEnabled === 'Enabled' };
        },
        { enabled: false },
      ),
    ]);
    return { versioning, tags, encryption, objectLock };
  }

  async function getBucketPermissions(bucket: string): Promise<BucketPermissions> {
    const client = getClient();
    const [publicAccessBlock, policy, ownership, cors] = await Promise.all([
      loadSection<
        BucketPermissions['publicAccessBlock'] extends Section<infer Value> ? Value : never
      >(async () => {
        const response = await client.send(new GetPublicAccessBlockCommand({ Bucket: bucket }));
        const configuration = response.PublicAccessBlockConfiguration;
        if (!configuration) return null;
        return {
          blockPublicAcls: configuration.BlockPublicAcls ?? false,
          ignorePublicAcls: configuration.IgnorePublicAcls ?? false,
          blockPublicPolicy: configuration.BlockPublicPolicy ?? false,
          restrictPublicBuckets: configuration.RestrictPublicBuckets ?? false,
        };
      }, null),
      loadSection<string | null>(
        async () =>
          (await client.send(new GetBucketPolicyCommand({ Bucket: bucket }))).Policy ?? null,
        null,
      ),
      loadSection<string | null>(async () => {
        const response = await client.send(
          new GetBucketOwnershipControlsCommand({ Bucket: bucket }),
        );
        return response.OwnershipControls?.Rules?.[0]?.ObjectOwnership ?? null;
      }, null),
      loadSection<string | null>(async () => {
        const response = await client.send(new GetBucketCorsCommand({ Bucket: bucket }));
        return response.CORSRules ? JSON.stringify(response.CORSRules) : null;
      }, null),
    ]);
    return { publicAccessBlock, policy, ownership, cors };
  }

  async function listObjects(
    bucket: string,
    prefix: string,
    continuationToken?: string,
  ): Promise<ObjectListing> {
    const response = await getClient().send(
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

  async function getObjectTags(bucket: string, key: string): Promise<Record<string, string>> {
    try {
      const response = await getClient().send(
        new GetObjectTaggingCommand({ Bucket: bucket, Key: key }),
      );
      return tagsToRecord(response.TagSet);
    } catch {
      // Tags are a secondary detail of the object page; the object itself must still load
      return {};
    }
  }

  async function getObjectMetadata(bucket: string, key: string): Promise<ObjectMetadata> {
    const [response, tags] = await Promise.all([
      getClient().send(new HeadObjectCommand({ Bucket: bucket, Key: key })),
      getObjectTags(bucket, key),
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

  async function downloadObject(bucket: string, key: string): Promise<ObjectDownload> {
    const response = await getClient().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!response.Body) throw new Error(`Object ${key} has no content.`);
    return {
      body: response.Body.transformToWebStream(),
      contentType: response.ContentType ?? null,
      contentLength: response.ContentLength ?? null,
    };
  }

  async function uploadObject(
    bucket: string,
    key: string,
    body: Readable | Uint8Array,
    contentType?: string,
  ): Promise<void> {
    // Upload switches to multipart for large bodies, so files are never buffered whole
    const upload = new Upload({
      client: getClient(),
      params: { Bucket: bucket, Key: key, Body: body, ContentType: contentType },
    });
    await upload.done();
  }

  async function deleteKeys(bucket: string, keys: string[]): Promise<void> {
    for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
      const batch = keys.slice(start, start + DELETE_BATCH_SIZE);
      await getClient().send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: batch.map((key) => ({ Key: key })), Quiet: true },
        }),
      );
    }
  }

  /** Deletes every object whose key starts with the prefix. An empty prefix empties the bucket. */
  async function deleteByPrefix(bucket: string, prefix: string): Promise<number> {
    let deletedCount = 0;
    let continuationToken: string | undefined;
    do {
      const page = await getClient().send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix || undefined,
          ContinuationToken: continuationToken,
        }),
      );
      const keys = (page.Contents ?? []).flatMap((object) => (object.Key ? [object.Key] : []));
      if (keys.length > 0) await deleteKeys(bucket, keys);
      deletedCount += keys.length;
      continuationToken = page.NextContinuationToken;
    } while (continuationToken);
    return deletedCount;
  }

  async function deleteObjects(
    bucket: string,
    keys: string[],
    prefixes: string[] = [],
  ): Promise<number> {
    await deleteKeys(bucket, keys);
    let deletedCount = keys.length;
    for (const prefix of prefixes) {
      deletedCount += await deleteByPrefix(bucket, prefix);
    }
    return deletedCount;
  }

  /**
   * Removes every object version and delete marker. A plain delete in a versioned bucket only
   * adds delete markers, which would leave the bucket impossible to delete.
   */
  async function emptyBucket(bucket: string): Promise<number> {
    let deletedCount = 0;
    let keyMarker: string | undefined;
    let versionIdMarker: string | undefined;
    do {
      const page = await getClient().send(
        new ListObjectVersionsCommand({
          Bucket: bucket,
          KeyMarker: keyMarker,
          VersionIdMarker: versionIdMarker,
          MaxKeys: DELETE_BATCH_SIZE,
        }),
      );
      const versions = [...(page.Versions ?? []), ...(page.DeleteMarkers ?? [])].flatMap(
        (version) => (version.Key ? [{ Key: version.Key, VersionId: version.VersionId }] : []),
      );
      if (versions.length > 0) {
        await getClient().send(
          new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: versions, Quiet: true } }),
        );
      }
      // Delete markers are bookkeeping, not objects the user stored
      deletedCount += page.Versions?.length ?? 0;
      keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
      versionIdMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined;
    } while (keyMarker);
    return deletedCount;
  }

  return {
    listBuckets,
    getBucket,
    createBucket,
    deleteBucket,
    getBucketProperties,
    getBucketPermissions,
    setVersioning,
    setBucketTags,
    listObjects,
    getObjectMetadata,
    downloadObject,
    uploadObject,
    deleteObjects,
    emptyBucket,
  };
}

export type S3Service = ReturnType<typeof createS3Service>;
