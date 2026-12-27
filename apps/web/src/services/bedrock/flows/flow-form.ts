const MAX_NAME_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 200;
const SUFFIX_LENGTH = 5;
// Bedrock's pattern for the names of flows and aliases
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?)+$/;

/** The start of the name that the forms suggest for a new service role. */
export const ROLE_NAME_PREFIX = 'AmazonBedrockExecutionRoleForFlows';

/** The console's words. It takes hyphens too: the name that it suggests has them. */
export const NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9 and _ (underscore). The name can have up to 50 characters.';
export const DESCRIPTION_CONSTRAINT = 'The description can have up to 200 characters.';

export function validateFlowName(name: string): string | undefined {
  if (!name) return 'Enter a name.';
  if (name.length <= MAX_NAME_LENGTH && NAME_PATTERN.test(name)) return undefined;
  return 'Use up to 50 letters, digits and single underscores or hyphens between them.';
}

export function validateFlowDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : undefined;
}

/** For example "new-flow-k3x9q", as the console suggests. */
export function suggestFlowName(): string {
  const suffix = Math.random()
    .toString(36)
    .slice(2, 2 + SUFFIX_LENGTH);
  return `new-flow-${suffix}`;
}

const COPY_SUFFIX = '-copy';

export function suggestCopyName(name: string): string {
  return `${name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length).replace(/[_-]$/, '')}${COPY_SUFFIX}`;
}
