import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatRevisionName } from './task-definitions-format';
import {
  useDeleteRevision,
  useDeregisterRevision,
  type RevisionReference,
} from './task-definitions-queries';

interface RevisionModalProps {
  revisions: RevisionReference[];
  onDismiss: () => void;
  /** Called after the call for every revision has returned, with the ones that succeeded. */
  onDone?: (succeeded: RevisionReference[]) => void;
}

function nameOf(reference: RevisionReference): string {
  return formatRevisionName(reference.family, reference.revision);
}

function titleFor(action: string, revisions: RevisionReference[]): string {
  const [only] = revisions;
  return revisions.length === 1 && only
    ? `${action} ${nameOf(only)}?`
    : `${action} ${revisions.length} task definition revisions?`;
}

/**
 * Runs the call for every revision, then reports the ones that worked in one green flash and
 * each failure in its own red one.
 */
function useRunForEach(
  run: (reference: RevisionReference) => Promise<unknown>,
  successVerb: string,
  failureHeader: string,
) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [isRunning, setIsRunning] = useState(false);

  async function runForEach(revisions: RevisionReference[]): Promise<RevisionReference[]> {
    setIsRunning(true);
    const outcomes = await Promise.all(
      revisions.map(async (reference) => {
        try {
          await run(reference);
          return { reference, error: null };
        } catch (error) {
          return { reference, error: error as ApiError };
        }
      }),
    );
    setIsRunning(false);
    const succeeded = outcomes.flatMap(({ reference, error }) => (error ? [] : [reference]));
    for (const { reference, error } of outcomes) {
      if (error) reportError(error, `${failureHeader} ${nameOf(reference)}`);
    }
    if (succeeded.length > 0) {
      notify({ type: 'success', content: `${successVerb} ${succeeded.map(nameOf).join(', ')}.` });
    }
    return succeeded;
  }

  return { runForEach, isRunning };
}

/** Deregister (built without a capture): the revisions turn INACTIVE. */
export function DeregisterModal({ revisions, onDismiss, onDone }: RevisionModalProps) {
  const deregister = useDeregisterRevision();
  const { runForEach, isRunning } = useRunForEach(
    (reference) => deregister.mutateAsync(reference),
    'Deregistered',
    'Failed to deregister',
  );

  async function confirm(): Promise<void> {
    const succeeded = await runForEach(revisions);
    onDone?.(succeeded);
    onDismiss();
  }

  return (
    <Modal
      visible
      header={titleFor('Deregister', revisions)}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isRunning} onClick={() => void confirm()}>
              Deregister
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      After you deregister a task definition revision, it is marked INACTIVE. Existing tasks and
      services that reference an INACTIVE revision continue to run, but you can&apos;t use it to run
      new tasks or create new services.
    </Modal>
  );
}

/** Delete (built without a capture): only INACTIVE revisions; they stay DELETE_IN_PROGRESS. */
export function DeleteRevisionsModal({ revisions, onDismiss, onDone }: RevisionModalProps) {
  const deleteRevision = useDeleteRevision();
  const { runForEach, isRunning } = useRunForEach(
    (reference) => deleteRevision.mutateAsync(reference),
    'Deleted',
    'Failed to delete',
  );

  async function confirm(): Promise<void> {
    const succeeded = await runForEach(revisions);
    onDone?.(succeeded);
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={titleFor('Delete', revisions)}
      confirmationText="delete"
      fieldLabel="To confirm deletion, type delete in the field."
      confirmLabel="Delete"
      loading={isRunning}
      onConfirm={() => void confirm()}
      onDismiss={onDismiss}
    >
      Deleting a task definition revision is permanent. Its status changes to DELETE_IN_PROGRESS
      until no task or service uses it, then it is removed.
    </TypedConfirmationModal>
  );
}
