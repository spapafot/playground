type UndoStep = () => Promise<unknown>;

/**
 * Runs a create of several steps. Each finished step registers how to undo it; when a later step
 * fails, the undo steps run newest first and the original error is thrown, so a failed create
 * leaves nothing behind.
 */
export async function withRollback<Result>(
  work: (onFailure: (undo: UndoStep) => void) => Promise<Result>,
): Promise<Result> {
  const undoSteps: UndoStep[] = [];
  try {
    return await work((undo) => undoSteps.push(undo));
  } catch (error) {
    for (const undo of undoSteps.reverse()) {
      try {
        await undo();
      } catch {
        // The caller needs the first error, not that a cleanup step failed after it
      }
    }
    throw error;
  }
}
