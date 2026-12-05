import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDeleteBlueprint } from '../build-assess-queries';
import { DeleteConfirmationModal } from '../components/DeleteConfirmationModal';

interface BlueprintToDelete {
  arn: string;
  name: string;
}

interface DeleteBlueprintsModalProps {
  blueprints: readonly BlueprintToDelete[];
  onDismiss: () => void;
  /** Called once at least one blueprint was deleted. */
  onDeleted: () => void;
}

/** Built without a capture: one or several blueprints, each failure reported on its own. */
export function DeleteBlueprintsModal({
  blueprints,
  onDismiss,
  onDeleted,
}: DeleteBlueprintsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteBlueprint = useDeleteBlueprint();
  const [isDeleting, setIsDeleting] = useState(false);
  const subject =
    blueprints.length === 1 ? (blueprints[0]?.name ?? '') : `${blueprints.length} blueprints`;

  async function confirm(): Promise<void> {
    setIsDeleting(true);
    const outcomes = await Promise.allSettled(
      blueprints.map((blueprint) => deleteBlueprint.mutateAsync(blueprint.arn)),
    );
    setIsDeleting(false);
    const deleted = blueprints.filter(
      (_blueprint, index) => outcomes[index]?.status === 'fulfilled',
    );
    outcomes.forEach((outcome, index) => {
      if (outcome.status === 'rejected') {
        reportError(
          outcome.reason as ApiError,
          `Failed to delete blueprint ${blueprints[index]?.name ?? ''}`,
        );
      }
    });
    if (deleted.length > 0) {
      notify({
        type: 'success',
        content:
          deleted.length === 1
            ? `Blueprint ${deleted[0]?.name ?? ''} deleted.`
            : `${deleted.length} blueprints deleted.`,
      });
      onDeleted();
    }
    onDismiss();
  }

  return (
    <DeleteConfirmationModal
      title={`Delete ${blueprints.length === 1 ? 'blueprint ' : ''}${subject}?`}
      isDeleting={isDeleting}
      onConfirm={() => void confirm()}
      onDismiss={onDismiss}
    >
      Delete {blueprints.length === 1 ? 'the blueprint ' : ''}
      <b>{subject}</b>? Projects that use {blueprints.length === 1 ? 'it' : 'them'} lose that custom
      output. You can&apos;t undo this action.
    </DeleteConfirmationModal>
  );
}
