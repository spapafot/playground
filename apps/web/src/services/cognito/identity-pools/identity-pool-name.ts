const MAX_NAME_LENGTH = 128;
/** The API also takes an underscore, which the console's text leaves out. */
const NAME_PATTERN = /^[\w\s+=,.@-]+$/;

export const NAME_CONSTRAINT =
  'Identity pool names are limited to 128 characters or less. Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ -';

export function validateIdentityPoolName(text: string): string | undefined {
  const name = text.trim();
  if (!name) return 'Identity pool name is required';
  if (name.length > MAX_NAME_LENGTH) return `Use up to ${MAX_NAME_LENGTH} characters`;
  return NAME_PATTERN.test(name)
    ? undefined
    : 'Use only letters, numbers, spaces and the characters + = , . @ - _';
}
