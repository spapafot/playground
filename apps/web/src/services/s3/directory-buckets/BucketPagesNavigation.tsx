import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import type { RouteChromeProps } from '../../types';
import { isDirectoryBucketName } from './directory-bucket-name';
import { directoryBucketPaths } from './directory-buckets-paths';

/**
 * The side navigation of the pages under /s3/buckets/<bucket>. Directory buckets share these
 * pages, and their path alone would highlight "General purpose buckets".
 */
export function BucketPagesNavigation({
  params,
  defaultItems,
  render,
}: RouteChromeProps<SideNavigationProps.Item>) {
  const isDirectoryBucket = isDirectoryBucketName(params.bucket ?? '');
  return render(defaultItems, isDirectoryBucket ? directoryBucketPaths.list : undefined);
}
