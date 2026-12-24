import { type OnFailure, withRollback } from '../shared/with-rollback.js';

/**
 * withRollback for a change that takes several EC2 calls. When an undo step fails too, the first
 * error also says so, with `leftoverText`: the user has to know that something stayed.
 */
export async function withReportedRollback<Result>(
  leftoverText: string,
  work: (onFailure: OnFailure) => Promise<Result>,
): Promise<Result> {
  let hasLeftovers = false;
  try {
    return await withRollback((onFailure) =>
      work((undo) =>
        onFailure(async () => {
          try {
            await undo();
          } catch (undoError) {
            hasLeftovers = true;
            throw undoError;
          }
        }),
      ),
    );
  } catch (error) {
    if (hasLeftovers && error instanceof Error) error.message += ` ${leftoverText}`;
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
