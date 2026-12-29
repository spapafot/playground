import type { StackDetail, StackSummary } from './cloudformation-types';

export type StatusTone = 'error' | 'success' | 'progress' | 'inactive' | 'warning';

/** The one status that ends in "_IN_PROGRESS" and waits for the user: a change set to execute. */
export const REVIEW_STATUS = 'REVIEW_IN_PROGRESS';
const DELETED_STATUS = 'DELETE_COMPLETE';

const TONES: Readonly<Record<string, StatusTone>> = {
  AVAILABLE: 'success',
  IN_SYNC: 'success',
  DRIFTED: 'warning',
  MODIFIED: 'warning',
  DELETED: 'error',
};

export function statusTone(status: string): StatusTone {
  const tone = TONES[status];
  if (tone) return tone;
  if (status.includes('FAILED') || status.includes('ROLLBACK')) return 'error';
  if (status.endsWith('_IN_PROGRESS') || status.endsWith('_PENDING')) return 'progress';
  return status.endsWith('_COMPLETE') ? 'success' : 'inactive';
}

export type StatusFilter = 'active' | 'complete' | 'failed' | 'deleted' | 'in-progress';

export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  active: 'Active',
  complete: 'Complete',
  failed: 'Failed',
  deleted: 'Deleted',
  'in-progress': 'In progress',
};

export function matchesStatusFilter(status: string, filter: StatusFilter): boolean {
  switch (filter) {
    case 'deleted':
      return status === DELETED_STATUS;
    case 'complete':
      return status.endsWith('_COMPLETE') && status !== DELETED_STATUS;
    case 'failed':
      return status.endsWith('_FAILED');
    case 'in-progress':
      return status.endsWith('_IN_PROGRESS');
    default:
      return status !== DELETED_STATUS;
  }
}

export function isMoving(status: string): boolean {
  return status.endsWith('_IN_PROGRESS') && status !== REVIEW_STATUS;
}

export function isDeleted({ status }: Pick<StackSummary, 'status'>): boolean {
  return status === DELETED_STATUS;
}

type StackState = Pick<StackSummary, 'status' | 'parentId'>;

const BUSY = 'Wait until the current operation of the stack ends.';
const GONE = 'The stack is deleted.';

/**
 * Why a stack can't be updated now, or null when it can. These reasons stand at a disabled button,
 * so each one says what the user can do instead.
 */
export function updateBlocker({ status, parentId }: StackState): string | null {
  if (isDeleted({ status })) return GONE;
  if (status === REVIEW_STATUS) {
    return 'The stack does not exist yet. Execute one of its change sets to create it.';
  }
  if (isMoving(status)) return BUSY;
  if (status === 'ROLLBACK_COMPLETE' || status === 'ROLLBACK_FAILED') {
    return 'The creation of this stack failed and was rolled back. It can only be deleted.';
  }
  if (status === 'DELETE_FAILED') {
    return 'The deletion of this stack failed. It can only be deleted.';
  }
  if (status === 'UPDATE_ROLLBACK_FAILED') {
    return 'The rollback of the last update failed. Continue the update rollback first.';
  }
  return parentId ? 'This is a nested stack. Update its root stack instead.' : null;
}

/** An update can't be interrupted by a deletion, a creation can. */
export function deleteBlocker({ status }: Pick<StackSummary, 'status'>): string | null {
  if (isDeleted({ status })) return GONE;
  if (status === 'DELETE_IN_PROGRESS') return 'The stack is being deleted.';
  const isUpdating = status.startsWith('UPDATE_') || status.startsWith('IMPORT_');
  return isUpdating && isMoving(status) ? BUSY : null;
}

export function terminationProtectionBlocker({ status, parentId }: StackState): string | null {
  if (isDeleted({ status })) return GONE;
  if (status === 'DELETE_IN_PROGRESS') return 'The stack is being deleted.';
  return parentId ? 'Change the termination protection of the root stack instead.' : null;
}

/** CloudFormation compares only stacks that are at rest and complete. */
export function driftBlocker({ status }: Pick<StackSummary, 'status'>): string | null {
  if (isDeleted({ status })) return GONE;
  if (isMoving(status)) return BUSY;
  const canBeChecked = [
    'CREATE_COMPLETE',
    'UPDATE_COMPLETE',
    'UPDATE_ROLLBACK_COMPLETE',
    'UPDATE_ROLLBACK_FAILED',
    'IMPORT_COMPLETE',
  ].includes(status);
  return canBeChecked ? null : `A stack in the status ${status} can't be checked for drift.`;
}

export function canCancelUpdate({ status }: Pick<StackSummary, 'status'>): boolean {
  return status === 'UPDATE_IN_PROGRESS';
}

export function canContinueRollback({ status }: Pick<StackSummary, 'status'>): boolean {
  return status === 'UPDATE_ROLLBACK_FAILED';
}

/** After a failure with "Disable rollback", the stack waits for a new update or its rollback. */
export function canRollBack({ status }: Pick<StackSummary, 'status'>): boolean {
  return status === 'CREATE_FAILED' || status === 'UPDATE_FAILED';
}

/** The next update of such a stack must keep "Disable rollback", or CloudFormation refuses it. */
export function needsDisabledRollback(stack: Pick<StackDetail, 'status'>): boolean {
  return canRollBack(stack);
}
