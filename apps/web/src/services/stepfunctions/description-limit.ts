const MAX_DESCRIPTION_LENGTH = 256;

/** For the description of a version or an alias. */
export function descriptionError(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `Use up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : undefined;
}
