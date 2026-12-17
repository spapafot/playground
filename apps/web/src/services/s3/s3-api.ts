import { API_BASE_PATH, request } from '../../api/client';
import type { Bucket } from '../../api/types';
import type {
  BucketPermissions,
  BucketProperties,
  CreateBucketInput,
  DeletedCount,
  DeleteObjectsInput,
  DownloadDisposition,
  ObjectDetail,
  ObjectListing,
  ObjectListPage,
  TagMap,
} from './s3-types';

/** The API returns 300 entries per page; 20 pages keep a huge folder from freezing the table. */
const MAX_LISTING_PAGES = 20;

/** The API path of one bucket, which every route about it starts with. */
export function bucketApiPath(bucketName: string): string {
  return `/s3/buckets/${encodeURIComponent(bucketName)}`;
}

function objectPath(bucketName: string, key: string): string {
  return `${bucketApiPath(bucketName)}/object?key=${encodeURIComponent(key)}`;
}

function objectsPath(bucketName: string, prefix: string, continuationToken?: string): string {
  const token = continuationToken
    ? `&continuationToken=${encodeURIComponent(continuationToken)}`
    : '';
  return `${bucketApiPath(bucketName)}/objects?prefix=${encodeURIComponent(prefix)}${token}`;
}

/** Plain URL for anchors: the browser downloads or opens the object without going through fetch. */
export function buildDownloadUrl(
  bucketName: string,
  key: string,
  disposition: DownloadDisposition,
): string {
  const path = `${bucketApiPath(bucketName)}/object/download?key=${encodeURIComponent(key)}`;
  return `${API_BASE_PATH}${path}&disposition=${disposition}`;
}

type RawObjectDetail = Omit<
  ObjectDetail,
  'metadata' | 'systemMetadata' | 'tags' | 'serverSideEncryption' | 'owner'
> &
  Partial<
    Pick<ObjectDetail, 'metadata' | 'systemMetadata' | 'tags' | 'serverSideEncryption' | 'owner'>
  >;

/** Older API builds omit the optional parts; the pages always get a complete object. */
function normalizeObjectDetail(raw: RawObjectDetail): ObjectDetail {
  return {
    ...raw,
    metadata: raw.metadata ?? {},
    systemMetadata: raw.systemMetadata ?? {},
    tags: raw.tags ?? {},
    serverSideEncryption: raw.serverSideEncryption ?? null,
    owner: raw.owner ?? null,
  };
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

  emptyBucket: (bucketName: string): Promise<DeletedCount> =>
    request<DeletedCount>(`${bucketApiPath(bucketName)}/empty`, { method: 'POST' }),

  getBucketProperties: (bucketName: string): Promise<BucketProperties> =>
    request<BucketProperties>(`${bucketApiPath(bucketName)}/properties`),

  getBucketPermissions: (bucketName: string): Promise<BucketPermissions> =>
    request<BucketPermissions>(`${bucketApiPath(bucketName)}/permissions`),

  putBucketVersioning: (bucketName: string, enabled: boolean): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/versioning`, { method: 'PUT', body: { enabled } }),

  putBucketTags: (bucketName: string, tags: TagMap): Promise<void> =>
    request<void>(`${bucketApiPath(bucketName)}/tags`, { method: 'PUT', body: { tags } }),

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

  getObject: async (bucketName: string, key: string): Promise<ObjectDetail> => {
    const body = await request<{ object: RawObjectDetail }>(objectPath(bucketName, key));
    return normalizeObjectDetail(body.object);
  },

  putObject: (bucketName: string, key: string, file: Blob): Promise<{ key: string }> =>
    request<{ key: string }>(objectPath(bucketName, key), {
      method: 'PUT',
      rawBody: file,
      contentType: file.type,
    }),

  /** S3 has no folders: the console shows a zero-byte object whose key ends in "/" as one. */
  createFolder: (bucketName: string, folderKey: string): Promise<{ key: string }> =>
    request<{ key: string }>(objectPath(bucketName, folderKey), { method: 'PUT' }),

  deleteObjects: (bucketName: string, input: DeleteObjectsInput): Promise<DeletedCount> =>
    request<DeletedCount>(`${bucketApiPath(bucketName)}/objects`, {
      method: 'DELETE',
      body: input,
    }),
};
