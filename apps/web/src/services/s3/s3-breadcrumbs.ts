import type { Breadcrumb, RouteParams } from '../types';
import { isDirectoryBucketName } from './directory-buckets/directory-bucket-name';
import { directoryBucketPaths } from './directory-buckets/directory-buckets-paths';
import { getObjectName, getParentPrefix, splitPrefixIntoFolders } from './s3-format';
import { PREFIX_PARAM, s3Paths, VERSION_PARAM } from './s3-paths';
import type { ObjectRef } from './s3-types';

export const BUCKETS_BREADCRUMB: Breadcrumb = { text: 'Buckets', href: s3Paths.buckets };
const DIRECTORY_BUCKETS_BREADCRUMB: Breadcrumb = {
  text: 'Directory buckets',
  href: directoryBucketPaths.list,
};

/** Folders (and the key on the object page) live in the "?prefix=" query parameter. */
export function readPrefix(searchParams: URLSearchParams): string {
  return searchParams.get(PREFIX_PARAM) ?? '';
}

export function readObjectRef(searchParams: URLSearchParams): ObjectRef {
  return {
    key: readPrefix(searchParams),
    versionId: searchParams.get(VERSION_PARAM) ?? undefined,
  };
}

export function readBucketName(params: RouteParams): string {
  return params.bucket ?? '';
}

/** Buckets > bucket > one crumb per folder of the prefix. */
export function buildFolderBreadcrumbs(bucketName: string, prefix: string): Breadcrumb[] {
  return [
    isDirectoryBucketName(bucketName) ? DIRECTORY_BUCKETS_BREADCRUMB : BUCKETS_BREADCRUMB,
    { text: bucketName, href: s3Paths.bucket(bucketName) },
    ...splitPrefixIntoFolders(prefix).map((folder) => ({
      text: folder.name,
      href: s3Paths.folder(bucketName, folder.prefix),
    })),
  ];
}

/** Buckets > bucket > folders > the object itself. */
export function buildObjectBreadcrumbs(bucketName: string, object: ObjectRef): Breadcrumb[] {
  return [
    ...buildFolderBreadcrumbs(bucketName, getParentPrefix(object.key)),
    { text: getObjectName(object.key), href: s3Paths.object(bucketName, object) },
  ];
}

/** Breadcrumbs of a page that acts on a folder of a bucket, ending with the page name. */
export function buildActionBreadcrumbs(
  pageName: string,
  buildPageHref: (bucketName: string, prefix: string) => string,
) {
  return (params: RouteParams, searchParams: URLSearchParams): Breadcrumb[] => {
    const bucketName = readBucketName(params);
    const prefix = readPrefix(searchParams);
    return [
      ...buildFolderBreadcrumbs(bucketName, prefix),
      { text: pageName, href: buildPageHref(bucketName, prefix) },
    ];
  };
}

export function buildBucketTitle(pageName: string) {
  return (params: RouteParams) => `${pageName} - S3 bucket ${readBucketName(params)}`;
}

/**
 * Buckets > bucket > the page that edits one of the bucket's settings. The route's ":name" is
 * passed on for the pages of named configurations.
 */
export function buildSettingBreadcrumbs(
  pageName: string,
  buildPageHref: (bucketName: string, configurationName: string) => string,
) {
  return (params: RouteParams): Breadcrumb[] => {
    const bucketName = readBucketName(params);
    return [
      ...buildFolderBreadcrumbs(bucketName, ''),
      { text: pageName, href: buildPageHref(bucketName, params.name ?? '') },
    ];
  };
}
