import type { UseMutationResult } from '@tanstack/react-query';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { UNCHANGED, type Unchanged } from './changed-values';
import { useFormFlash } from './use-form-flash';

interface ActionDialogProps<Input> {
  title: string;
  confirmLabel: string;
  action: UseMutationResult<unknown, ApiError, Input>;
  /**
   * What the action is called with, null while a field of the dialog is invalid, or UNCHANGED
   * when there is nothing to save.
   */
  toInput: () => Input | null | Unchanged;
  successText: string;
  failureHeader: string;
  onDismiss: () => void;
  /** Runs after a success. The dialog closes itself. */
  onDone?: () => void;
  /** Errors of the dialog's fields show after the first confirm. */
  children: ReactNode | ((showErrors: boolean) => ReactNode);
}

/** A dialog that runs one action on a resource, without a typed confirmation. */
export function ActionDialog<Input>({
  title,
  confirmLabel,
  action,
  toInput,
  successText,
  failureHeader,
  onDismiss,
  onDone,
  children,
}: ActionDialogProps<Input>) {
  const flash = useFormFlash(`vpc-dialog-${title}`);
  const [hasConfirmed, setHasConfirmed] = useState(false);

  function confirm(): void {
    setHasConfirmed(true);
    const input = toInput();
    if (input === null || action.isPending) return;
    if (input === UNCHANGED) {
      onDismiss();
      return;
    }
    action.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(successText);
        onDone?.();
      },
      onError: (error) => flash.reportFailure(error, failureHeader),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={action.isPending} onClick={confirm}>
              {confirmLabel}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {typeof children === 'function' ? children(hasConfirmed) : children}
    </Modal>
  );
}
