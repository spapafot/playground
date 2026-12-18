import { useState } from 'react';

import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import type { TagMap } from '../s3-types';

/**
 * Tag rows of a create form. The rows show their errors only after the form was submitted.
 * `takenKey` names a key that another field of the form already sets, with the reason.
 */
export function useTagDrafts(isSubmitted: boolean, takenKey?: { key: string; reason: string }) {
  const [tags, setTags] = useState<TagDraft[]>([]);
  const errors = validateTags(tags).map(
    (error, index) =>
      error ?? (takenKey && tags[index]?.key.trim() === takenKey.key ? takenKey.reason : null),
  );

  return {
    tags,
    setTags,
    shownErrors: isSubmitted ? errors : [],
    hasErrors: errors.some((error) => error !== null),
    /** For the request body: left out when there are no tags. */
    optionalTagMap: (): { tags?: TagMap } => (tags.length > 0 ? { tags: toTagMap(tags) } : {}),
  };
}
