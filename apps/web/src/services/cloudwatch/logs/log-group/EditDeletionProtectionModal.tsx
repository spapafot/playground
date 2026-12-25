import Checkbox from '@cloudscape-design/components/checkbox';
import { useState } from 'react';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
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
  const setDeletionProtection = useSetDeletionProtection(logGroupName);
  const [wasEnabled] = useState(isEnabled);
  const [checked, setChecked] = useState(isEnabled);

  function save(): void {
    if (checked === wasEnabled) {
      onDismiss();
      return;
    }
    setDeletionProtection.mutate(checked, {
      onSuccess: () => {
        const state = checked ? 'turned on' : 'turned off';
        notify({
          type: 'success',
          content: `Deletion protection ${state} for log group ${logGroupName}.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Deletion protection"
      saveLabel="Save"
      saving={setDeletionProtection.isPending}
      error={dialogFailure(setDeletionProtection.error, 'Failed to update deletion protection')}
      onSave={save}
      onDismiss={onDismiss}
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
    </FormModal>
  );
}
