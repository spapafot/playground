import type { ReactNode } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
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

/** The shell of every Settings "Manage" dialog: the save, its success flash and its error. */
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
  const mutation = useUpdateSetting(update);

  function save(): void {
    mutation.mutate(value, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully updated ${sectionName}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={header}
      saveLabel={saveLabel}
      saveDisabled={isSaveDisabled}
      saving={mutation.isPending}
      error={dialogFailure(mutation.error, `Failed to update ${sectionName}`)}
      onSave={save}
      onDismiss={onDismiss}
    >
      {children}
    </FormModal>
  );
}
