import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useUpdateSetting } from './settings-queries';

interface SettingsModalProps<Variables> {
  header: string;
  /** The section named in the flash, for example "EBS encryption". */
  sectionName: string;
  saveLabel?: string;
  /** The values to save; the modal calls update with them. */
  value: Variables;
  update: (value: Variables) => Promise<void>;
  /** For example while a field of the dialog is invalid. */
  isSaveDisabled?: boolean;
  onDismiss: () => void;
  children: ReactNode;
}

/** The shell of every Settings "Manage" dialog: Cancel, the save button and the flashes. */
export function SettingsModal<Variables>({
  header,
  sectionName,
  saveLabel = 'Update',
  value,
  update,
  isSaveDisabled = false,
  onDismiss,
  children,
}: SettingsModalProps<Variables>) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const mutation = useUpdateSetting(update);

  function save(): void {
    mutation.mutate(value, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated ${sectionName}.` });
        onDismiss();
      },
      onError: (error: ApiError) => reportError(error, `Failed to update ${sectionName}`),
    });
  }

  return (
    <Modal
      visible
      header={header}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={mutation.isPending}
              disabled={isSaveDisabled}
              onClick={save}
            >
              {saveLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {children}
    </Modal>
  );
}
