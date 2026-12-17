import type { Tag } from '@aws-sdk/client-s3files';
import type { TagMap } from '../shared/s3-area-common.js';

/** S3 Files takes a list of at least one tag, so no tags means no list. */
export function toFileSystemTags(tags: TagMap = {}): Tag[] | undefined {
  const entries = Object.entries(tags);
  return entries.length > 0 ? entries.map(([key, value]) => ({ key, value })) : undefined;
}
