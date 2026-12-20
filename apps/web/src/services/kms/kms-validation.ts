import { validateTags, type TagDraft } from '../../utils/tags';

// AWS allows 256 characters including the "alias/" prefix
export const MAX_ALIAS_LENGTH = 250;
const ALIAS_PATTERN = /^[a-zA-Z0-9/_-]+$/;
const RESERVED_ALIAS_PREFIX = 'aws/';
// KMS alias names start with "alias/", which the API adds: typed, it would be doubled
const ALIAS_PREFIX = 'alias/';
const RESERVED_TAG_PREFIX = 'aws:';

export const TAKEN_ALIAS_MESSAGE = 'This alias is already in use. Choose another alias.';

/** The message for an alias the API would refuse, or null; the alias has no "alias/" prefix. */
export function validateAlias(alias: string): string | null {
  if (!alias) return 'Enter an alias.';
  if (alias.length > MAX_ALIAS_LENGTH) return `Use ${MAX_ALIAS_LENGTH} characters or fewer.`;
  if (!ALIAS_PATTERN.test(alias)) {
    return 'Use only letters, numbers, slashes (/), underscores (_) and dashes (-).';
  }
  if (alias.startsWith(RESERVED_ALIAS_PREFIX)) {
    return 'Alias names that begin with aws/ are reserved for AWS managed keys.';
  }
  if (alias.startsWith(ALIAS_PREFIX)) return 'Enter the alias without "alias/". KMS adds it.';
  return null;
}

/** validateTags plus the "aws:" prefix that KMS reserves. */
export function validateKeyTags(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map((message, index) => {
    if (message !== null) return message;
    return tags[index]?.key.trim().startsWith(RESERVED_TAG_PREFIX)
      ? "Tag keys can't start with aws:."
      : null;
  });
}
