export const MAX_TAG_COUNT = 50;
/** The limits of every AWS service, in Unicode characters. */
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
/** AWS keeps keys with this prefix, in any case, for its own tags in every service. */
const RESERVED_TAG_PREFIX = 'aws:';

/** A tag row while it is being edited; keys may still be empty or repeated. */
export interface TagDraft {
  key: string;
  value: string;
}

/** Tags AWS sets itself, which users can't add, change or remove. */
export function isReservedTagKey(key: string): boolean {
  return key.trim().toLowerCase().startsWith(RESERVED_TAG_PREFIX);
}

/** One entry per tag row: the message for that row, or null when the row is valid. */
export function validateTags(tags: TagDraft[]): Array<string | null> {
  return tags.map((tag, tagIndex) => {
    const key = tag.key.trim();
    if (!key) {
      return 'Enter a tag key.';
    }
    if (isReservedTagKey(key)) {
      return `Tag keys can't start with "${RESERVED_TAG_PREFIX}".`;
    }
    if (countCharacters(key) > MAX_TAG_KEY_LENGTH) {
      return `Tag keys can have up to ${MAX_TAG_KEY_LENGTH} characters.`;
    }
    if (countCharacters(tag.value) > MAX_TAG_VALUE_LENGTH) {
      return `Tag values can have up to ${MAX_TAG_VALUE_LENGTH} characters.`;
    }
    const isRepeated = tags.some(
      (other, otherIndex) => otherIndex < tagIndex && other.key.trim() === key,
    );
    return isRepeated ? 'Tag keys must be unique.' : null;
  });
}

/** Counts code points, as AWS does, so an emoji counts once. */
function countCharacters(text: string): number {
  return [...text].length;
}

export function toTagMap(tags: TagDraft[]): Record<string, string> {
  return Object.fromEntries(tags.map((tag) => [tag.key.trim(), tag.value]));
}

export function fromTagMap(tags: Readonly<Record<string, string>>): TagDraft[] {
  return Object.entries(tags).map(([key, value]) => ({ key, value }));
}
