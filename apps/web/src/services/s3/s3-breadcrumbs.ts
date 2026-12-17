import type { Breadcrumb, RouteParams } from '../types';
import { splitPrefixIntoFolders } from './s3-format';
import { PREFIX_PARAM, s3Paths } from './s3-paths';

export const BUCKETS_BREADCRUMB: Breadcrumb = { text: 'Buckets', href: s3Paths.buckets };

/** Folders (and the key on the object page) live in the "?prefix=" query parameter. */
export function readPrefix(searchParams: URLSearchParams): string {
  return searchParams.get(PREFIX_PARAM) ?? '';
}

export function readBucketName(params: RouteParams): string {
  return params.bucket ?? '';
}

/** Buckets > bucket > one crumb per folder of the prefix. */
export function buildFolderBreadcrumbs(bucketName: string, prefix: string): Breadcrumb[] {
  return [
    BUCKETS_BREADCRUMB,
    { text: bucketName, href: s3Paths.bucket(bucketName) },
    ...splitPrefixIntoFolders(prefix).map((folder) => ({
      text: folder.name,
      href: s3Paths.folder(bucketName, folder.prefix),
    })),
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
