import { validateTags, type TagDraft } from '../../utils/tags';

/** AWS keeps tag keys with this prefix, in any case, for itself. */
const RESERVED_TAG_PREFIX = 'aws:';

/** The shared tag rules plus AWS's reserved prefix, which Lambda refuses. */
export function validateLambdaTags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map((error, index) => {
    if (error) return error;
    const key = tags[index]?.key.trim().toLowerCase() ?? '';
    return key.startsWith(RESERVED_TAG_PREFIX)
      ? `Tag keys can't start with "${RESERVED_TAG_PREFIX}".`
      : null;
  });
}
