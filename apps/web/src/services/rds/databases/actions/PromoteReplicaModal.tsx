import Box from '@cloudscape-design/components/box';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { DbInstance } from '../../rds-types';
import { usePromoteInstance } from '../databases-queries';
import { ConfirmActionModal } from './ConfirmActionModal';

interface PromoteReplicaModalProps {
  instance: DbInstance;
  onDismiss: () => void;
}

/** Built without a capture: the console opens a page with backup settings instead. */
export function PromoteReplicaModal({ instance, onDismiss }: PromoteReplicaModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const promote = usePromoteInstance();

  function confirm(): void {
    promote.mutate(instance.id, {
      onSuccess: () => notify({ type: 'success', content: `Promoting ${instance.id}.` }),
      onError: (error) => reportError(error, `Failed to promote ${instance.id}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmActionModal
      title="Promote read replica?"
      confirmLabel="Promote read replica"
      loading={promote.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Promoting {instance.id} makes it a standalone DB instance that no longer replicates from{' '}
        {instance.readReplicaSourceId}. You can&apos;t undo this action.
      </Box>
    </ConfirmActionModal>
  );
}
