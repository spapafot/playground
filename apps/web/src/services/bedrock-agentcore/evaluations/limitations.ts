/** What the emulator does not compute. Shown where a user would otherwise wait for a score. */
export const EVALUATOR_LIMITATION =
  'The emulator keeps evaluators, but its evaluations call no model or function and give no scores.';

export const BATCH_EVALUATION_LIMITATION =
  'The emulator runs no evaluators: a batch evaluation completes without sessions and scores.';

export const CONFIGURATION_LIMITATION =
  'The emulator keeps evaluation configurations but samples no traces, so they give no scores.';
