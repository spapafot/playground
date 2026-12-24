import { validateTags, type TagDraft } from '../../../utils/tags';

/** Load balancing and the Recycle Bin refuse other characters in a tag, which EC2 itself accepts. */
const PLAIN_TAG_TEXT = /^[\p{L}\p{Z}\p{N}_.:/=+\-@]*$/u;
export const PLAIN_TAG_TEXT_ERROR = 'Use only letters, numbers, spaces and + - = . _ : / @.';

export function isPlainTagText(text: string): boolean {
  return PLAIN_TAG_TEXT.test(text);
}

/** One entry per tag row: the message for that row, or null when the row is valid. */
export function validatePlainTags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map((error, index) => {
    const { key = '', value = '' } = tags[index] ?? {};
    if (error) return error;
    return isPlainTagText(key) && isPlainTagText(value) ? null : PLAIN_TAG_TEXT_ERROR;
  });
}
