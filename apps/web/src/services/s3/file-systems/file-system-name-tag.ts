import type { TagMap } from '../s3-types';

/** S3 Files reads the name of a file system or an access point from this tag. */
export const NAME_TAG_KEY = 'Name';

/** For the request body: the tags with the name, left out when there are none. */
export function withNameTag(name: string, tags: TagMap = {}): { tags?: TagMap } {
  const allTags = name.trim() ? { ...tags, [NAME_TAG_KEY]: name.trim() } : tags;
  return Object.keys(allTags).length > 0 ? { tags: allTags } : {};
}
