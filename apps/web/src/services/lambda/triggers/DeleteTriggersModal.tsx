import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { describeTrigger } from './describe-trigger';
import type { Trigger } from './trigger-types';
import { useRemoveTriggers } from './triggers-api';

interface DeleteTriggersModalProps {
  functionName: string;
  /** The published version whose triggers are deleted, or undefined for the function. */
  qualifier?: string;
  triggers: Trigger[];
  onDismiss: () => void;
  onDeleted: () => void;
}

export function DeleteTriggersModal({
  functionName,
  qualifier,
  triggers,
  onDismiss,
  onDeleted,
}: DeleteTriggersModalProps) {
  const { notify } = useNotifications();
  const removeTriggers = useRemoveTriggers(functionName, qualifier);
  const descriptions = triggers.map(describeTrigger);
  // Two schedules leave the same note
  const notes = new Set(descriptions.flatMap(({ deleteNote }) => deleteNote ?? []));

  function confirm(): void {
    removeTriggers.mutate(triggers, {
      onSuccess: ({ removedCount, failures }) => {
        if (removedCount > 0) {
          notify({
            type: 'success',
            content:
              removedCount === 1
                ? 'The trigger was successfully deleted.'
                : `${removedCount} triggers were successfully deleted.`,
          });
        }
        for (const failure of failures) {
          notify({
            type: 'error',
            header: 'Failed to delete the trigger',
            content: failure.message,
          });
        }
        onDeleted();
      },
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmModal
      title={triggers.length === 1 ? 'Delete trigger' : `Delete ${triggers.length} triggers`}
      confirmLabel="Delete"
      loading={removeTriggers.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">
          The function stops receiving events from {descriptions.map(({ name }) => name).join(', ')}
          .
        </Box>
        {[...notes].map((note) => (
          <Box key={note} variant="p">
            {note}
          </Box>
        ))}
      </SpaceBetween>
    </ConfirmModal>
  );
}
