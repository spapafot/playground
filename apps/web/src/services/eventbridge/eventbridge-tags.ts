import { type TagDraft, validateTags } from '../../utils/tags';

const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const RESERVED_TAG_PREFIX = 'aws:';

/**
 * The shared checks plus EventBridge's limits. TagsEditor only shows errors under the key, so
 * a value that is too long is reported on its row's key as well.
 */
export function validateEventBridgeTags(tags: TagDraft[]): Array<string | null> {
  const sharedErrors = validateTags(tags);
  return tags.map((tag, index) => {
    if (sharedErrors[index]) return sharedErrors[index];
    const key = tag.key.trim();
    if (key.length > MAX_TAG_KEY_LENGTH) {
      return `Tag keys can have up to ${MAX_TAG_KEY_LENGTH} characters.`;
    }
    if (key.toLowerCase().startsWith(RESERVED_TAG_PREFIX)) {
      return 'Tag keys can\'t start with "aws:".';
    }
    if (tag.value.length > MAX_TAG_VALUE_LENGTH) {
      return `Tag values can have up to ${MAX_TAG_VALUE_LENGTH} characters.`;
    }
    return null;
  });
}

/** Unlike the other services, EventBridge Scheduler refuses a tag without a value. */
export function validateScheduleGroupTags(tags: TagDraft[]): Array<string | null> {
  const errors = validateEventBridgeTags(tags);
  return tags.map(
    ({ value }, index) =>
      errors[index] ?? (value ? null : 'Enter a value. Every tag of a schedule group needs one.'),
  );
}

export function hasTagErrors(errors: Array<string | null>): boolean {
  return errors.some((error) => error !== null);
}

/** Row index to message, the shape TagsEditor's keyErrors expects. */
export function toKeyErrors(errors: Array<string | null>): Record<number, string> {
  const keyErrors: Record<number, string> = {};
  errors.forEach((error, index) => {
    if (error) keyErrors[index] = error;
  });
  return keyErrors;
}
