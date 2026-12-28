import { EMPTY_VALUE } from '../../../../../config';
import type { StatusDisplay } from '../../../bedrock-format';
import { sentenceCase } from '../../safeguards-format';
import type { PolicyTestResult, PolicyTestWithResult } from './policy-tests-types';

const RUNNING_STATUSES = new Set(['NOT_STARTED', 'SCHEDULED', 'IN_PROGRESS']);

export function isTestRunning(result: PolicyTestResult | null): boolean {
  return result !== null && RUNNING_STATUSES.has(result.status);
}

/** The tests that passed and failed in their last run. */
export function runResultCounts(tests: readonly PolicyTestWithResult[]): {
  passed: number;
  failed: number;
} {
  const countOf = (runResult: string) =>
    tests.filter(({ result }) => result?.runResult === runResult).length;
  return { passed: countOf('PASSED'), failed: countOf('FAILED') };
}

/** Of the tests that have a result, "-" when none has. */
export function passRateText(tests: readonly PolicyTestWithResult[]): string {
  const { passed, failed } = runResultCounts(tests);
  const total = passed + failed;
  return total === 0 ? EMPTY_VALUE : `${Math.round((passed / total) * 100)}%`;
}

/** Whether the test passed, once its run is completed. */
export function executionResult(result: PolicyTestResult | null): StatusDisplay | undefined {
  if (!result) return undefined;
  if (isTestRunning(result)) return { label: 'In progress', type: 'in-progress' };
  if (result.runResult === 'PASSED') return { label: 'Passed', type: 'success' };
  if (result.runResult === 'FAILED') return { label: 'Failed', type: 'error' };
  // The run itself failed, or it has no result
  return {
    label: result.status ? sentenceCase(result.status) : EMPTY_VALUE,
    type: result.status === 'FAILED' ? 'error' : 'info',
  };
}
