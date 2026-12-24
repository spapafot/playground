import { hashKey } from '@tanstack/react-query';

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
  return validateTagKeys(tags).map((keyError, index) => {
    if (keyError) {
      return keyError;
    }
    return countCharacters(tags[index]?.value ?? '') > MAX_TAG_VALUE_LENGTH
      ? `Tag values can have up to ${MAX_TAG_VALUE_LENGTH} characters.`
      : null;
  });
}

/** The key rules of AWS tags alone, for forms that show key and value errors apart. */
export function validateTagKeys(tags: TagDraft[]): Array<string | null> {
  return validateKeyValueRows(tags).map((rowError, index) => {
    const key = tags[index]?.key.trim() ?? '';
    if (rowError || !key) {
      return rowError;
    }
    if (isReservedTagKey(key)) {
      return `Tag keys can't start with "${RESERVED_TAG_PREFIX}".`;
    }
    return countCharacters(key) > MAX_TAG_KEY_LENGTH
      ? `Tag keys can have up to ${MAX_TAG_KEY_LENGTH} characters.`
      : null;
  });
}

/**
 * Only empty and repeated keys, for key-value lists that are not AWS tags (Docker labels), where
 * AWS's reserved prefix and tag lengths don't apply.
 */
export function validateKeyValueRows(rows: TagDraft[]): Array<string | null> {
  return rows.map((row, rowIndex) => {
    const key = row.key.trim();
    if (!key) {
      return 'Enter a tag key.';
    }
    const isRepeated = rows.some(
      (other, otherIndex) => otherIndex < rowIndex && other.key.trim() === key,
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

/** The tags that a form can edit. Those of AWS go into ReservedTags, and no save sends them. */
export function editableTags(tags: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => !isReservedTagKey(key)));
}

/** Whether a form changed the tags it was opened with. Without a change it has nothing to save. */
export function hasTagChanges(
  loaded: Readonly<Record<string, string>>,
  edited: Readonly<Record<string, string>>,
): boolean {
  return hashKey([editableTags(loaded)]) !== hashKey([edited]);
}

/** The tags that AWS set itself. */
export function reservedTags(tags: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => isReservedTagKey(key)));
}

export function fromTagMap(tags: Readonly<Record<string, string>>): TagDraft[] {
  return Object.entries(tags).map(([key, value]) => ({ key, value }));
}
