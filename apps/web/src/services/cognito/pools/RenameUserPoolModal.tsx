import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { useState, type FormEvent } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { NAME_CONSTRAINT, validateName } from './pool-names';
import { useRenameUserPool } from './pools-queries';

interface RenameUserPoolModalProps {
  pool: { id: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function RenameUserPoolModal({ pool, onDismiss }: RenameUserPoolModalProps) {
  const { notify } = useNotifications();
  const rename = useRenameUserPool();
  const [name, setName] = useState(pool.name);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const nameError = hasSubmitted ? validateName(name) : null;

  function save(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (validateName(name) !== null || rename.isPending) return;
    if (name === pool.name) {
      onDismiss();
      return;
    }
    rename.mutate(
      { poolId: pool.id, value: name },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `User pool renamed to ${name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <FormModal
      header="Rename user pool"
      saving={rename.isPending}
      error={dialogFailure(rename.error, 'Failed to rename user pool')}
      onSave={() => save()}
      onDismiss={onDismiss}
    >
      <form onSubmit={save}>
        <FormField label="User pool name" constraintText={NAME_CONSTRAINT} errorText={nameError}>
          <Input
            value={name}
            ariaLabel="User pool name"
            onChange={({ detail }) => setName(detail.value)}
          />
        </FormField>
      </form>
    </FormModal>
  );
}
