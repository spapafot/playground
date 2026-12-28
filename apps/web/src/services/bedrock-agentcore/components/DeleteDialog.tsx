import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';

interface DeleteDialogProps<Variables> {
  title: string;
  /** What is deleted and what is lost with it. */
  children: ReactNode;
  /** The word that the dialog asks for. */
  confirmationText: string;
  fieldLabel: string;
  confirmLabel?: string;
  deletion: Pick<UseMutationResult<void, ApiError, Variables>, 'mutate' | 'isPending' | 'error'>;
  /** What the deletion is called with, usually the ID. */
  variables: Variables;
  successText: string;
  failureTitle: string;
  /** For a refusal that the user can do something about, such as parts to delete first. */
  staysOpenOnFailure?: boolean;
  onDismiss: () => void;
  onDeleted?: () => void;
}

/**
 * A typed confirmation in the console's own words, which differ from one AgentCore resource to the
 * next. Mount it only while it is open.
 */
export function DeleteDialog<Variables>({
  title,
  children,
  confirmationText,
  fieldLabel,
  confirmLabel = 'Delete',
  deletion,
  variables,
  successText,
  failureTitle,
  staysOpenOnFailure = false,
  onDismiss,
  onDeleted,
}: DeleteDialogProps<Variables>) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const failure = staysOpenOnFailure ? dialogFailure(deletion.error, failureTitle) : undefined;

  function confirmDelete(): void {
    deletion.mutate(variables, {
      onSuccess: () => {
        notify({ type: 'success', content: successText });
        onDeleted?.();
        onDismiss();
      },
      onError: (error) => {
        if (staysOpenOnFailure) return;
        reportError(error, failureTitle);
        onDismiss();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={title}
      confirmationText={confirmationText}
      fieldLabel={fieldLabel}
      confirmLabel={confirmLabel}
      loading={deletion.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {failure ? (
        <SpaceBetween size="m">
          {children}
          <DialogError error={failure} />
        </SpaceBetween>
      ) : (
        children
      )}
    </TypedConfirmationModal>
  );
}
