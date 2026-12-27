import type { UseMutationResult } from '@tanstack/react-query';
import Alert, { type AlertProps } from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { type ApiError, isUnsupported } from '../../../api/client';
import { UNCHANGED, type Unchanged } from './changed-values';
import { useFormFlash } from '../../../shell/use-form-flash';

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

interface Failure {
  /** The header of the refused try: the user can change the dialog's fields after it. */
  header: string;
  error: ApiError;
}

/** What went wrong, focused so that it is seen and read out. */
function FailureAlert({ header, error }: Failure) {
  const alertRef = useRef<AlertProps.Ref>(null);
  useEffect(() => alertRef.current?.focus(), [error]);
  const unsupported = isUnsupported(error);
  return (
    <Box margin={{ top: 'l' }}>
      <Alert
        ref={alertRef}
        type={unsupported ? 'info' : 'error'}
        header={unsupported ? 'Not supported by the emulator' : header}
      >
        {error.message}
      </Alert>
    </Box>
  );
}

/**
 * A dialog that runs one action on a resource, without a typed confirmation. It closes after a
 * success. After a failure it stays open with its input and shows the error.
 */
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
  const [failure, setFailure] = useState<Failure | null>(null);

  function confirm(): void {
    setHasConfirmed(true);
    const input = toInput();
    if (input === null || action.isPending) return;
    if (input === UNCHANGED) {
      onDismiss();
      return;
    }
    setFailure(null);
    action.mutate(input, {
      onSuccess: () => {
        flash.reportSuccess(successText);
        onDone?.();
        onDismiss();
      },
      onError: (error) => setFailure({ header: failureHeader, error }),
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
      {failure && <FailureAlert {...failure} />}
    </Modal>
  );
}
