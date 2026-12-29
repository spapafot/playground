const SUFFIX_LENGTH = 5;

/** A name as the console suggests one, for example "harness_a1b2c". */
export function suggestName(prefix: string): string {
  const suffix = Math.random()
    .toString(36)
    .slice(2, 2 + SUFFIX_LENGTH);
  return `${prefix}${suffix}`;
}
