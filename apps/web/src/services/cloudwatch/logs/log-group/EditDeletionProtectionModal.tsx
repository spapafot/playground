import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useSetDeletionProtection } from '../logs-queries';

interface EditDeletionProtectionModalProps {
  logGroupName: string;
  isEnabled: boolean;
  onDismiss: () => void;
}

/**
 * Built without a capture. A protected group cannot be deleted, so the console needs a way
 * back; the checkbox copies the create page's wording.
 */
export function EditDeletionProtectionModal({
  logGroupName,
  isEnabled,
  onDismiss,
}: EditDeletionProtectionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setDeletionProtection = useSetDeletionProtection(logGroupName);
  const [checked, setChecked] = useState(isEnabled);

  function save(): void {
    setDeletionProtection.mutate(checked, {
      onSuccess: () => {
        const state = checked ? 'turned on' : 'turned off';
        notify({
          type: 'success',
          content: `Deletion protection ${state} for log group ${logGroupName}.`,
        });
      },
      onError: (error) => reportError(error, 'Failed to update deletion protection'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header="Deletion protection"
      closeAriaLabel="Close modal"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={onDismiss}>Cancel</Button>
            <Button variant="primary" loading={setDeletionProtection.isPending} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <Checkbox
        checked={checked}
        description={
          'Deletion protection helps prevent accidental or unintended deletion of log groups ' +
          'that store critical operational or compliance data.'
        }
        onChange={({ detail }) => setChecked(detail.checked)}
      >
        Deletion protection
      </Checkbox>
    </Modal>
  );
}
