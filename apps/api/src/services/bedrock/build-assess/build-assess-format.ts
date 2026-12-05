/** The last segment of an ARN ("…:blueprint/<id>"), or the value itself when it has no "/". */
export function arnResourceId(arn: string): string {
  const slash = arn.lastIndexOf('/');
  return slash === -1 ? arn : arn.slice(slash + 1);
}

export function toIsoString(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'ResourceNotFoundException'
  );
}

/**
 * Awaits every read and keeps the ones that succeeded. A resource deleted between a list and the
 * read of its details answers ResourceNotFoundException and is left out; any other failure fails
 * the whole call.
 */
export async function settledExceptNotFound<Result>(
  reads: readonly Promise<Result>[],
): Promise<Result[]> {
  const outcomes = await Promise.allSettled(reads);
  const results: Result[] = [];
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') results.push(outcome.value);
    else if (!isNotFoundError(outcome.reason)) throw outcome.reason;
  }
  return results;
}
