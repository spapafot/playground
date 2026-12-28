import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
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
  deletion: Pick<UseMutationResult<void, ApiError, Variables>, 'mutate' | 'isPending'>;
  /** What the deletion is called with, usually the ID. */
  variables: Variables;
  successText: string;
  failureTitle: string;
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
  onDismiss,
  onDeleted,
}: DeleteDialogProps<Variables>) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirmDelete(): void {
    deletion.mutate(variables, {
      onSuccess: () => {
        notify({ type: 'success', content: successText });
        onDeleted?.();
      },
      onError: (error) => reportError(error, failureTitle),
      onSettled: onDismiss,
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
      {children}
    </TypedConfirmationModal>
  );
}
