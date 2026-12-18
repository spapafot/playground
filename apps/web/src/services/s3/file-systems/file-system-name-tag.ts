import type { TagMap } from '../s3-types';

/** S3 Files reads the name of a file system or an access point from this tag. */
export const NAME_TAG_KEY = 'Name';

/** The Name tag is taken while the form's name field sets it. */
export function nameTagOf(name: string): { key: string; reason: string } | undefined {
  return name.trim()
    ? {
        key: NAME_TAG_KEY,
        reason: 'The name above sets the Name tag. Remove this tag or clear the name.',
      }
    : undefined;
}

/** For the request body: the tags with the name, left out when there are none. */
export function withNameTag(name: string, tags: TagMap = {}): { tags?: TagMap } {
  const allTags = name.trim() ? { ...tags, [NAME_TAG_KEY]: name.trim() } : tags;
  return Object.keys(allTags).length > 0 ? { tags: allTags } : {};
}
