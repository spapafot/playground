import { type TagDraft, validateTags } from '../../../utils/tags';

// Bedrock's own pattern for the keys and the values of tags
const TAG_PATTERN = /^[a-zA-Z0-9\s._:/=+@-]*$/;
const ALLOWED_CHARACTERS = 'letters from A to Z, digits, spaces and . _ : / = + - @';

/**
 * One entry per tag row: the message for that row, or null. Bedrock takes fewer characters than
 * other services. `stored` are the tags that the form was opened with; one that the user leaves
 * alone passes in any case.
 */
export function validateBedrockTags(
  tags: TagDraft[],
  stored: readonly TagDraft[] = [],
): (string | null)[] {
  return validateTags(tags).map((message, index) => {
    const { key, value } = tags[index]!;
    if (message || stored.some((tag) => tag.key === key && tag.value === value)) return message;
    if (!TAG_PATTERN.test(key)) return `A tag key can have only ${ALLOWED_CHARACTERS}`;
    return TAG_PATTERN.test(value) ? null : `A tag value can have only ${ALLOWED_CHARACTERS}`;
  });
}
