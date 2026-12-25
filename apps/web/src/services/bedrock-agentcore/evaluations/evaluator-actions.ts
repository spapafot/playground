import { NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { isBuiltIn, isChanging } from './evaluations-format';
import type { EvaluatorSummary } from './evaluations-types';

type EvaluatorState = Pick<EvaluatorSummary, 'type' | 'isLocked' | 'status'>;

/** Undefined for an evaluator that can be deleted. */
export function deleteDisabledReason(evaluator: EvaluatorState): string | undefined {
  if (isBuiltIn(evaluator)) return "A built-in evaluator can't be deleted.";
  return isChanging(evaluator) ? NO_CHANGE_WHILE_SETTLING : undefined;
}

/** Undefined for an evaluator that can be edited. */
export function editDisabledReason(evaluator: EvaluatorState): string | undefined {
  if (isChanging(evaluator)) return NO_CHANGE_WHILE_SETTLING;
  if (isBuiltIn(evaluator)) return "A built-in evaluator can't be changed.";
  return evaluator.isLocked
    ? 'An enabled evaluation configuration uses this evaluator. Disable the configuration first.'
    : undefined;
}
