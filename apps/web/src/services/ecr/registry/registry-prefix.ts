/** What ECR calls the prefix that stands for every repository. */
const ROOT_PREFIX = 'ROOT';
const PREFIX_PATTERN =
  /^[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*)*\/?$/;

/** A form's choice between a prefix and none. */
export interface PrefixChoice {
  isRoot: boolean;
  prefix: string;
}

export function isRootPrefix(prefix: string): boolean {
  return prefix === ROOT_PREFIX;
}

export function prefixToSend({ isRoot, prefix }: PrefixChoice): string {
  return isRoot ? ROOT_PREFIX : prefix.trim();
}

export function validatePrefix(
  choice: PrefixChoice,
  { minLength, maxLength }: { minLength: number; maxLength: number },
): string | null {
  if (choice.isRoot) return null;
  const prefix = choice.prefix.trim();
  if (prefix.length === 0) return 'Enter a prefix.';
  if (prefix.length < minLength) return `The prefix must be at least ${minLength} characters.`;
  if (prefix.length > maxLength) return `The prefix can be at most ${maxLength} characters.`;
  return PREFIX_PATTERN.test(prefix)
    ? null
    : 'Use lowercase letters and numbers, separated by single ".", "_", "-" or "/" characters.';
}
