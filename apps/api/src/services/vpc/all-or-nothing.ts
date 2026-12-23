/** Takes one change back. */
type Undo = () => Promise<unknown>;

/** Makes one change and answers how to take it back. */
export type Change = () => Promise<Undo>;

const NOT_RESTORED =
  'Some changes before the failure could not be taken back. Open the page again to see what was saved.';

/**
 * Makes the changes in their order. EC2 has no transaction for an edit of several calls, so when
 * one fails, the ones before it are taken back, the newest first, and the failure is thrown.
 */
export async function applyAllOrNothing(changes: readonly Change[]): Promise<void> {
  const undos: Undo[] = [];
  try {
    for (const change of changes) undos.push(await change());
  } catch (error) {
    if (!(await takeBack(undos)) && error instanceof Error) {
      error.message = `${error.message} ${NOT_RESTORED}`;
    }
    throw error;
  }
}

/** Runs every undo, also after one fails. False when one failed. */
async function takeBack(undos: readonly Undo[]): Promise<boolean> {
  let isRestored = true;
  for (const undo of [...undos].reverse()) {
    try {
      await undo();
    } catch {
      isRestored = false;
    }
  }
  return isRestored;
}
