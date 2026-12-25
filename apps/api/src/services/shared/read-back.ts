/**
 * Reads what a finished save stored. A failure here must not look like a refused save, because the
 * form would then undo its earlier steps, such as a new service role that is in use by now. The
 * plain error becomes a 500. `stored` says what was saved, such as "The job was created".
 */
export async function readBack<Result>(
  stored: string,
  read: () => Promise<Result>,
): Promise<Result> {
  try {
    return await read();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${stored}, but it could not be read afterwards: ${reason}`, { cause: error });
  }
}
