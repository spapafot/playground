import { withRollback } from '../shared/with-rollback.js';

/** Registers how to undo a finished step, and the sentence that says what stays if that fails. */
type OnFailure = (undo: () => Promise<unknown>, leftover?: string) => void;

/** The messages of EC2 end with or without a period. */
function asSentence(message: string): string {
  return /[.!?]$/.test(message) ? message : `${message}.`;
}

/**
 * withRollback for a change that takes several EC2 calls. When an undo step fails too, the first
 * error also says so, with the sentences of the failed steps and then `leftoverText`: the user has
 * to know that something stayed.
 */
export async function withReportedRollback<Result>(
  leftoverText: string,
  work: (onFailure: OnFailure) => Promise<Result>,
): Promise<Result> {
  const leftovers: string[] = [];
  let hasLeftovers = false;
  try {
    return await withRollback((onFailure) =>
      work((undo, leftover) =>
        onFailure(async () => {
          try {
            await undo();
          } catch (undoError) {
            hasLeftovers = true;
            if (leftover) leftovers.push(leftover);
            throw undoError;
          }
        }),
      ),
    );
  } catch (error) {
    if (hasLeftovers && error instanceof Error) {
      error.message = [asSentence(error.message), ...leftovers, leftoverText].join(' ');
    }
    throw error;
  }
}

/**
 * Runs the second step of a change whose first step is final, such as a purchase. When it fails,
 * the error starts with `doneText`: without it the user would repeat what already happened.
 */
export async function afterFinalStep<Result>(
  doneText: string,
  step: () => Promise<Result>,
): Promise<Result> {
  try {
    return await step();
  } catch (error) {
    if (error instanceof Error) error.message = `${doneText} ${error.message}`;
    throw error;
  }
}
