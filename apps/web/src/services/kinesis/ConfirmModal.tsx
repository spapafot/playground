import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../api/client';
import { dialogFailure } from '../../components/dialog-failure';
import { DialogError } from '../../components/DialogError';
import { useNotifications } from '../../shell/notifications';

interface ConfirmModalProps<Variables> {
  title: string;
  confirmLabel: string;
  children: ReactNode;
  action: Pick<UseMutationResult<void, ApiError, Variables>, 'mutate' | 'isPending' | 'error'>;
  variables: Variables;
  successText: string;
  failureTitle: string;
  onDismiss: () => void;
}

/** Asks once before an action that takes something away. A refusal stays in the dialog. */
export function ConfirmModal<Variables>({
  title,
  confirmLabel,
  children,
  action,
  variables,
  successText,
  failureTitle,
  onDismiss,
}: ConfirmModalProps<Variables>) {
  const { notify } = useNotifications();
  const failure = dialogFailure(action.error, failureTitle);

  function confirm(): void {
    action.mutate(variables, {
      onSuccess: () => {
        notify({ type: 'success', content: successText });
        onDismiss();
      },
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
      <SpaceBetween size="l">
        <div>{children}</div>
        {failure && <DialogError error={failure} />}
      </SpaceBetween>
    </Modal>
  );
}
