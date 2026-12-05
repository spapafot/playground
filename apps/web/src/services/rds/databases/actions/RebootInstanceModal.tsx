import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { DbInstance } from '../../rds-types';
import { useRebootInstance } from '../databases-queries';
import { ConfirmActionModal } from './ConfirmActionModal';

interface RebootInstanceModalProps {
  instance: DbInstance;
  onDismiss: () => void;
}

/** Built without a capture. The failover option shows for Multi-AZ instances only. */
export function RebootInstanceModal({ instance, onDismiss }: RebootInstanceModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const reboot = useRebootInstance();
  const [forceFailover, setForceFailover] = useState(false);

  function confirm(): void {
    reboot.mutate(
      { id: instance.id, forceFailover },
      {
        onSuccess: () => notify({ type: 'success', content: `Rebooting ${instance.id}.` }),
        onError: (error) => reportError(error, `Failed to reboot ${instance.id}`),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <ConfirmActionModal
      title="Reboot DB instance?"
      confirmLabel="Confirm"
      loading={reboot.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">Are you sure you want to reboot {instance.id}?</Box>
      {instance.multiAZ && (
        <Checkbox
          checked={forceFailover}
          description="The standby in the other Availability Zone becomes the primary."
          onChange={({ detail }) => setForceFailover(detail.checked)}
        >
          Reboot with failover?
        </Checkbox>
      )}
    </ConfirmActionModal>
  );
}
