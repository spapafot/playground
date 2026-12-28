import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';

import { dialogFailure } from '../../../../../components/dialog-failure';
import { FormModal } from '../../../../../components/FormModal';
import { useNotifications } from '../../../../../shell/notifications';
import { useRenameStyle } from '../../applications-queries';

const MAX_NAME_LENGTH = 128;
const NAME_PATTERN = /^[\w\s+=,.@-]+$/;

function validateName(name: string): string | undefined {
  if (name.length === 0) return 'Enter a style name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  return NAME_PATTERN.test(name) ? undefined : 'Use letters, numbers, spaces and + = , . @ - _';
}

/** Built without a capture. */
export function RenameStyleModal({
  poolId,
  styleId,
  currentName,
  onDismiss,
}: {
  poolId: string;
  styleId: string;
  currentName: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const renameStyle = useRenameStyle(poolId, styleId);
  const [name, setName] = useState(currentName);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const newName = name.trim();
  const nameError = validateName(newName);

  function save(): void {
    setHasSubmitted(true);
    if (nameError) return;
    renameStyle.mutate(newName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Style renamed to ${newName}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Rename style"
      saving={renameStyle.isPending}
      onSave={save}
      onDismiss={onDismiss}
      error={dialogFailure(renameStyle.error, 'Failed to rename the style')}
    >
      <FormField
        label="Style name"
        constraintText={`Up to ${MAX_NAME_LENGTH} letters, numbers, spaces and + = , . @ - _`}
        errorText={hasSubmitted ? nameError : undefined}
      >
        <Input value={name} onChange={({ detail }) => setName(detail.value)} />
      </FormField>
    </FormModal>
  );
}
