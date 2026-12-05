import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { NAME_CONSTRAINT, validateName } from './pool-names';
import { useRenameUserPool } from './pools-queries';

interface RenameUserPoolModalProps {
  pool: { id: string; name: string };
  onDismiss: () => void;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function RenameUserPoolModal({ pool, onDismiss }: RenameUserPoolModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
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
        onError: (error) => reportError(error, 'Failed to rename user pool'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Rename user pool"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={rename.isPending} onClick={() => save()}>
              Save changes
            </Button>
          </SpaceBetween>
        </Box>
      }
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
    </Modal>
  );
}
