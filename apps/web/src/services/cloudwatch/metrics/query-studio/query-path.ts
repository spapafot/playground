/** CloudWatch's limit on a saved query's path, in UTF-8 bytes. */
const MAX_PATH_BYTES = 1015;

/** The error for a saved query name such as "team/latency", or null when it can be saved. */
export function validateQueryPath(path: string, takenPaths: readonly string[]): string | null {
  const trimmed = path.trim();
  if (!trimmed) return 'Enter a name.';
  if (new TextEncoder().encode(trimmed).length > MAX_PATH_BYTES) {
    return `The name can have up to ${MAX_PATH_BYTES} bytes.`;
  }
  if (trimmed.startsWith('/') || trimmed.endsWith('/')) {
    return "The name can't start or end with a slash.";
  }
  if (trimmed.includes('//')) return "Folder names can't be empty (//).";
  return takenPaths.includes(trimmed) ? 'A saved query with this name already exists.' : null;
}
