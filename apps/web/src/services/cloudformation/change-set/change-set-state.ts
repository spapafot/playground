import type { ChangeSetDetail, ChangeSetSummary } from '../cloudformation-types';

type ChangeSetState = Pick<ChangeSetSummary, 'status' | 'executionStatus' | 'rootChangeSetId'>;

/** CloudFormation still creates or deletes the change set, so its changes are not known yet. */
export function isUnfinished({ status }: Pick<ChangeSetSummary, 'status'>): boolean {
  return /_(PENDING|IN_PROGRESS)$/.test(status);
}

/** Why a change set can't be executed now, or null when it can. */
export function executionBlocker({
  status,
  executionStatus,
  rootChangeSetId,
}: ChangeSetState): string | null {
  if (executionStatus === 'AVAILABLE') return null;
  if (rootChangeSetId) {
    return 'This change set belongs to a nested stack. Execute the change set of its root stack.';
  }
  switch (executionStatus) {
    case 'EXECUTE_IN_PROGRESS':
      return 'The change set is being executed.';
    case 'EXECUTE_COMPLETE':
      return 'The change set was executed already.';
    case 'EXECUTE_FAILED':
      return 'The execution of this change set failed. Create a new one.';
    case 'OBSOLETE':
      return 'The stack was changed after this change set was created. Create a new one.';
    default:
      return status === 'FAILED'
        ? 'The change set was not created, so there is nothing to execute.'
        : 'Wait until the change set is created.';
  }
}

/** A change set that works and changes no resource, for example only an output or a tag. */
export function changesNoResource({ status, changes }: ChangeSetDetail): boolean {
  return status === 'CREATE_COMPLETE' && changes.length === 0;
}
