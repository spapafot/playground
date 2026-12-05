import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteFunction } from '../lambda-queries';

const CONFIRMATION_TEXT = 'confirm';

export interface DeleteFunctionModalProps {
  /** One name from the detail page, one or more from the list. */
  functionNames: string[];
  onDismiss: () => void;
  /** Called after the functions were deleted, for example to leave the detail page. */
  onDeleted: () => void;
}

/** As captured for one function; the several-functions wording is built without a capture. */
export function DeleteFunctionModal({
  functionNames,
  onDismiss,
  onDeleted,
}: DeleteFunctionModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteFunction = useDeleteFunction();
  const [typedText, setTypedText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const isConfirmed = typedText.trim() === CONFIRMATION_TEXT;
  const isSingle = functionNames.length === 1;

  async function confirmDelete(): Promise<void> {
    if (!isConfirmed || isDeleting) return;
    setIsDeleting(true);
    const deletedNames: string[] = [];
    for (const functionName of functionNames) {
      try {
        await deleteFunction.mutateAsync(functionName);
        deletedNames.push(functionName);
      } catch (error) {
        if (error instanceof ApiError) {
          reportError(error, `Failed to delete function ${functionName}`);
        }
      }
    }
    setIsDeleting(false);
    if (deletedNames.length > 0) {
      notify({
        type: 'success',
        content:
          deletedNames.length === 1
            ? `Function ${deletedNames[0]} deleted successfully.`
            : `${deletedNames.length} functions deleted successfully.`,
      });
      onDeleted();
    }
    onDismiss();
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    void confirmDelete();
  }

  return (
    <Modal
      visible
      header={
        isSingle
          ? `Delete function ${functionNames[0]}`
          : `Delete ${functionNames.length} functions`
      }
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
              disabled={!isConfirmed}
              loading={isDeleting}
              onClick={() => void confirmDelete()}
            >
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit}>
        <SpaceBetween size="m">
          <Alert type="warning">
            Deleting a function permanently removes the function code. The related logs, roles, test
            event schemas, and triggers are retained in your account.
          </Alert>
          {!isSingle && (
            <ul aria-label="Functions to delete">
              {functionNames.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          )}
          <FormField
            label={<b>To confirm deletion, type &quot;{CONFIRMATION_TEXT}&quot; in the field.</b>}
          >
            <Input
              value={typedText}
              placeholder={CONFIRMATION_TEXT}
              ariaLabel="Confirm deletion"
              autoComplete={false}
              onChange={({ detail }) => setTypedText(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
