import { validateTags, type TagDraft } from '../../../utils/tags';

/** One character less than in the other AWS services. */
const MAX_KEY_LENGTH = 127;

/** Counts code points, as EC2 does, so an emoji counts once. */
export function tagKeyLengthError(key: string): string | null {
  return [...key.trim()].length > MAX_KEY_LENGTH
    ? `Tag keys can have up to ${MAX_KEY_LENGTH} characters.`
    : null;
}

/** validateTags with the key limit of EC2. */
export function validateEc2Tags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map(
    (error, index) => error ?? tagKeyLengthError(tags[index]?.key ?? ''),
  );
}
