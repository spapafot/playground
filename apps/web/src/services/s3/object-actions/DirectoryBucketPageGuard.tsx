import type { ComponentType } from 'react';

import { NotFoundState } from '../../../components/NotFoundState';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { s3Paths } from '../s3-paths';
import { useBucketLocation, useObjectLocation } from '../use-bucket-location';

export interface DirectoryBucketPageGuardProps {
  page: ComponentType;
  /** The page's title, for example "Edit legal hold". */
  pageName: string;
  /** Action pages take a folder in "?prefix=", object setting pages an object key. */
  location: 'folder' | 'object';
}

/**
 * Shows a page that directory buckets don't offer only for general purpose buckets: the menus
 * leave such pages out, but a saved link can still open them.
 */
export function DirectoryBucketPageGuard({
  page: Page,
  pageName,
  location,
}: DirectoryBucketPageGuardProps) {
  const { bucketName, prefix } = useBucketLocation();
  const { object } = useObjectLocation();
  if (!isDirectoryBucketName(bucketName)) return <Page />;
  const back =
    location === 'object'
      ? { backHref: s3Paths.object(bucketName, object), backText: 'View the object' }
      : { backHref: s3Paths.folder(bucketName, prefix), backText: 'View the folder' };
  return (
    <NotFoundState
      title="Not available for directory buckets"
      message={`"${pageName}" isn't available for the objects of directory buckets.`}
      {...back}
    />
  );
}
