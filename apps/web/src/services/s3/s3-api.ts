import { API_BASE_PATH, request } from '../../api/client';
import type { Bucket } from '../../api/types';
import type { EncryptionSettings } from './encryption/encryption-draft';
import type {
  BucketPermissions,
  BucketProperties,
  CreateBucketInput,
  DeleteObjectsInput,
  DeleteResult,
  DownloadDisposition,
  ObjectDetail,
  ObjectListing,
  ObjectListPage,
  ObjectRef,
  ObjectVersion,
  TagsChange,
  VersionListing,
  VersionListPage,
  VersionMarker,
} from './s3-types';
import type { UploadSettings } from './upload/upload-settings';

/** The API returns 300 entries per page; 20 pages keep a huge folder from freezing the table. */
const MAX_LISTING_PAGES = 20;

/** The API path of one bucket, which every route about it starts with. */
export function bucketApiPath(bucketName: string): string {
  return `/s3/buckets/${encodeURIComponent(bucketName)}`;
}

/** The API path of one object, or of one of its settings such as "/acl". */
export function objectApiPath(bucketName: string, object: ObjectRef, setting = ''): string {
  const version = object.versionId ? `&versionId=${encodeURIComponent(object.versionId)}` : '';
  const query = `key=${encodeURIComponent(object.key)}${version}`;
  return `${bucketApiPath(bucketName)}/object${setting}?${query}`;
}

/** The settings travel in the query string, because the body is the file itself. */
function uploadPath(bucketName: string, key: string, settings: Partial<UploadSettings>): string {
  const query = `settings=${encodeURIComponent(JSON.stringify(settings))}`;
  return `${objectApiPath(bucketName, { key })}&${query}`;
}

function objectsPath(bucketName: string, prefix: string, continuationToken?: string): string {
  const token = continuationToken
    ? `&continuationToken=${encodeURIComponent(continuationToken)}`
    : '';
  return `${bucketApiPath(bucketName)}/objects?prefix=${encodeURIComponent(prefix)}${token}`;
}

function versionsPath(bucketName: string, prefix: string, marker?: VersionMarker): string {
  const search = new URLSearchParams({ prefix });
  if (marker) search.set('keyMarker', marker.keyMarker);
  if (marker?.versionIdMarker) search.set('versionIdMarker', marker.versionIdMarker);
  return `${bucketApiPath(bucketName)}/object-versions?${search}`;
}

/** Plain URL for anchors: the browser downloads or opens the object without going through fetch. */
export function buildDownloadUrl(
  bucketName: string,
  object: ObjectRef,
  disposition: DownloadDisposition,
): string {
  const path = objectApiPath(bucketName, object, '/download');
  return `${API_BASE_PATH}${path}&disposition=${disposition}`;
}

export interface CreateFolderInput {
  /** Ends with "/". */
  folderKey: string;
  /** Null uses the default encryption of the bucket. */
  encryption: EncryptionSettings | null;
}

export const s3Api = {
  createBucket: (input: CreateBucketInput): Promise<{ name: string }> =>
    request<{ name: string }>('/s3/buckets', { method: 'POST', body: input }),

  getBucket: async (bucketName: string): Promise<Bucket> => {
    const body = await request<{ bucket: Bucket }>(bucketApiPath(bucketName));
    return body.bucket;
  },

  deleteBucket: (bucketName: string): Promise<void> =>
    request<void>(bucketApiPath(bucketName), { method: 'DELETE' }),

  emptyBucket: (bucketName: string): Promise<DeleteResult> =>
    request<DeleteResult>(`${bucketApiPath(bucketName)}/empty`, { method: 'POST' }),

  getBucketProperties: (bucketName: string): Promise<BucketProperties> =>
    request<BucketProperties>(`${bucketApiPath(bucketName)}/properties`),

  getBucketPermissions: (bucketName: string): Promise<BucketPermissions> =>
    request<BucketPermissions>(`${bucketApiPath(bucketName)}/permissions`),

  putBucketVersioning: (bucketName: string, enabled: boolean): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/versioning`, { method: 'PUT', body: { enabled } }),

  putBucketTags: (bucketName: string, change: TagsChange): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/tags`, { method: 'PUT', body: change }),

  listObjectsPage: (
    bucketName: string,
    prefix: string,
    continuationToken?: string,
  ): Promise<ObjectListPage> =>
    request<ObjectListPage>(objectsPath(bucketName, prefix, continuationToken)),

  /** Follows continuation tokens so the table can sort, filter and paginate client-side. */
  listAllObjects: async (bucketName: string, prefix: string): Promise<ObjectListing> => {
    const listing: ObjectListing = { folders: [], objects: [], isTruncated: false };
    let continuationToken: string | undefined;
    for (let pageNumber = 0; pageNumber < MAX_LISTING_PAGES; pageNumber += 1) {
      const page = await s3Api.listObjectsPage(bucketName, prefix, continuationToken);
      listing.folders.push(...page.folders);
      listing.objects.push(...page.objects);
      if (!page.nextContinuationToken) {
        return listing;
      }
      continuationToken = page.nextContinuationToken;
    }
    listing.isTruncated = true;
    return listing;
  },

  /** Like listAllObjects, with every version and delete marker. */
  listAllVersions: async (bucketName: string, prefix: string): Promise<VersionListing> => {
    const listing: VersionListing = { folders: [], versions: [], isTruncated: false };
    let marker: VersionMarker | undefined;
    for (let pageNumber = 0; pageNumber < MAX_LISTING_PAGES; pageNumber += 1) {
      const page = await request<VersionListPage>(versionsPath(bucketName, prefix, marker));
      listing.folders.push(...page.folders);
      listing.versions.push(...page.versions);
      if (!page.nextMarker) {
        return listing;
      }
      marker = page.nextMarker;
    }
    listing.isTruncated = true;
    return listing;
  },

  getObject: async (bucketName: string, object: ObjectRef): Promise<ObjectDetail> => {
    const body = await request<{ object: ObjectDetail }>(objectApiPath(bucketName, object));
    return body.object;
  },

  getObjectVersions: async (bucketName: string, key: string): Promise<ObjectVersion[]> => {
    const path = objectApiPath(bucketName, { key }, '/versions');
    return (await request<{ versions: ObjectVersion[] }>(path)).versions;
  },

  putObject: (
    bucketName: string,
    key: string,
    file: Blob,
    settings: UploadSettings,
  ): Promise<{ key: string }> =>
    request<{ key: string }>(uploadPath(bucketName, key, settings), {
      method: 'PUT',
      rawBody: file,
      contentType: file.type,
    }),

  /** S3 has no folders: the console shows a zero-byte object whose key ends in "/" as one. */
  createFolder: (
    bucketName: string,
    { folderKey, encryption }: CreateFolderInput,
  ): Promise<{ key: string }> =>
    request<{ key: string }>(
      encryption
        ? uploadPath(bucketName, folderKey, { encryption })
        : objectApiPath(bucketName, { key: folderKey }),
      { method: 'PUT' },
    ),

  deleteObjects: (bucketName: string, input: DeleteObjectsInput): Promise<DeleteResult> =>
    request<DeleteResult>(`${bucketApiPath(bucketName)}/objects`, {
      method: 'DELETE',
      body: input,
    }),
};
