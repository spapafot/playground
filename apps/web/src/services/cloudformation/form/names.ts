const MAX_NAME_LENGTH = 128;
const NAME_PATTERN = /^[a-zA-Z][-a-zA-Z0-9]*$/;
const SUFFIX_LENGTH = 8;
export const MAX_DESCRIPTION_LENGTH = 1024;

/** The rule for the names of stacks and change sets. `kind` begins the message. */
export function validateName(name: string, kind: 'stack' | 'change set'): string | null {
  if (!name) return `Enter a ${kind} name.`;
  if (name.length > MAX_NAME_LENGTH) {
    return `A ${kind} name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return NAME_PATTERN.test(name)
    ? null
    : `A ${kind} name must begin with a letter and contain only letters, numbers and hyphens.`;
}

/** The name that the form starts with, for example "shop-1a2b3c4d". */
export function suggestChangeSetName(stackName: string): string {
  const suffix = crypto.randomUUID().slice(0, SUFFIX_LENGTH);
  return `${stackName.slice(0, MAX_NAME_LENGTH - SUFFIX_LENGTH - 1)}-${suffix}`;
}

export function validateDescription(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? `A description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
    : null;
}
