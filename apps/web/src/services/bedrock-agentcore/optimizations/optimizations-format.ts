import { type StatusDisplay, toolStatus } from '../tools/tools-format';
import type { AbTestCandidate, AbTestExecutionStatus } from './optimizations-types';

/** What the emulator does not do. Shown where a user would otherwise wait for a result. */
export const AB_TEST_LIMITATION =
  'The emulator keeps A/B tests, but it splits no traffic between the variants and computes no results.';

export const CANDIDATE_TYPES: Record<AbTestCandidate['type'], string> = {
  TARGET: 'Gateway target',
  BUNDLE: 'Configuration bundle',
  TARGET_AND_BUNDLE: 'Gateway target and configuration bundle',
};

const EXECUTION_STATUSES: Record<AbTestExecutionStatus, StatusDisplay> = {
  NOT_STARTED: { type: 'pending', label: 'Not started' },
  RUNNING: { type: 'success', label: 'Running' },
  PAUSED: { type: 'stopped', label: 'Paused' },
  STOPPED: { type: 'stopped', label: 'Stopped' },
};

export function abTestStatus(status: string | null): StatusDisplay | null {
  return toolStatus(status);
}

export function executionStatusDisplay(status: AbTestExecutionStatus | null): StatusDisplay | null {
  return status && EXECUTION_STATUSES[status];
}

/** The resource ID at the end of an ARN, for a resource whose name is not at hand. */
export function idOfArn(arn: string): string {
  return arn.split('/').at(-1) ?? arn;
}
