import { isBuiltIn } from './evaluations-format';
import type { EvaluatorSummary } from './evaluations-types';

/** Undefined for an evaluator that can be edited. */
export function editDisabledReason(
  evaluator: Pick<EvaluatorSummary, 'type' | 'isLocked'>,
): string | undefined {
  if (isBuiltIn(evaluator)) return "A built-in evaluator can't be changed.";
  return evaluator.isLocked
    ? 'An enabled evaluation configuration uses this evaluator. Disable the configuration first.'
    : undefined;
}
