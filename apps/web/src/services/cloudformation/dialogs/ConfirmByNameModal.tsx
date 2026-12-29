import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, type ReactNode, useState } from 'react';

import { FormModal } from '../../../components/FormModal';
import type { FailureMessage } from '../../../shell/notifications';

interface ConfirmByNameModalProps {
  header: string;
  name: string;
  /** For example 'Type "shop" to confirm deletion of the stack.' */
  fieldLabel: string;
  confirmLabel: string;
  confirmDisabled?: boolean;
  isConfirming: boolean;
  error: FailureMessage | undefined;
  onConfirm: () => void;
  onDismiss: () => void;
  children: ReactNode;
}

/** A deletion that the user confirms with the name. It stays open until the answer is there. */
export function ConfirmByNameModal({
  header,
  name,
  fieldLabel,
  confirmLabel,
  confirmDisabled = false,
  isConfirming,
  error,
  onConfirm,
  onDismiss,
  children,
}: ConfirmByNameModalProps) {
  const [typedName, setTypedName] = useState('');
  const isBlocked = confirmDisabled || typedName.trim() !== name;

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!isBlocked && !isConfirming) onConfirm();
  }

  return (
    <FormModal
      header={header}
      saving={isConfirming}
      saveLabel={confirmLabel}
      saveDisabled={isBlocked}
      error={error}
      onSave={onConfirm}
      onDismiss={() => {
        if (!isConfirming) onDismiss();
      }}
    >
      <form onSubmit={submit}>
        <SpaceBetween size="m">
          {children}
          <FormField label={fieldLabel}>
            <Input
              value={typedName}
              placeholder={name}
              ariaRequired
              autoComplete={false}
              onChange={({ detail }) => setTypedName(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </FormModal>
  );
}
