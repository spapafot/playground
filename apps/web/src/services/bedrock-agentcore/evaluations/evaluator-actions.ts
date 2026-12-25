import { isBuiltIn, isChanging } from './evaluations-format';
import type { EvaluatorSummary } from './evaluations-types';

type EvaluatorState = Pick<EvaluatorSummary, 'type' | 'isLocked' | 'status'>;

const CHANGING_REASON = 'The service is still working on the last change.';

/** Undefined for an evaluator that can be deleted. */
export function deleteDisabledReason(evaluator: EvaluatorState): string | undefined {
  if (isBuiltIn(evaluator)) return "A built-in evaluator can't be deleted.";
  return isChanging(evaluator) ? CHANGING_REASON : undefined;
}

/** Undefined for an evaluator that can be edited. */
export function editDisabledReason(evaluator: EvaluatorState): string | undefined {
  if (isChanging(evaluator)) return CHANGING_REASON;
  if (isBuiltIn(evaluator)) return "A built-in evaluator can't be changed.";
  return evaluator.isLocked
    ? 'An enabled evaluation configuration uses this evaluator. Disable the configuration first.'
    : undefined;
}
