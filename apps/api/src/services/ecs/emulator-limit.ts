/** "this emulator holds at most 64 clusters; delete one before creating another" */
const LIMIT_MESSAGE = /holds at most (\d+) (clusters|services)/;
const BAD_REQUEST = 400;

/**
 * The emulator's own advice, to delete one, does not help: a deleted cluster or service still
 * counts. Any other error comes back as it is.
 */
export function explainEmulatorLimit(error: unknown): unknown {
  const match = error instanceof Error ? LIMIT_MESSAGE.exec(error.message) : null;
  if (!match) return error;
  const [, limit, kind] = match;
  return Object.assign(
    new Error(
      `The emulator holds at most ${limit} ${kind}, and deleted ones count too. Only a new emulator, which starts empty, clears them.`,
    ),
    { name: 'LimitExceededException', $metadata: { httpStatusCode: BAD_REQUEST } },
  );
}
