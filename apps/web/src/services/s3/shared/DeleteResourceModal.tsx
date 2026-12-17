import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';

interface DeleteResourceModalProps<Input> {
  /** Singular and lower case, for example "access point". */
  resourceType: string;
  /** The text to type. Keep it in the page's own state: the refreshed list drops the row. */
  resourceName: string;
  /** "Delete" unless the console names the removal otherwise, for example "Deregister". */
  verb?: string;
  /** Replaces 'Successfully deleted <type> "<name>"', for resources without a name. */
  successMessage?: string;
  /** What the delete destroys or needs first. */
  children: ReactNode;
  mutation: Pick<UseMutationResult<unknown, ApiError, Input>, 'mutate' | 'isPending' | 'error'>;
  input: Input;
  onDismiss: () => void;
  /** Extra work after a successful delete, such as leaving the deleted resource's page. */
  onDeleted?: () => void;
}

/**
 * The console's "To confirm deletion, type ..." dialog of the S3 areas. Mount it only while it is
 * open. A refusal, such as "not empty", shows in the dialog.
 */
export function DeleteResourceModal<Input>({
  resourceType,
  resourceName,
  verb = 'Delete',
  successMessage = `Successfully deleted ${resourceType} "${resourceName}"`,
  children,
  mutation,
  input,
  onDismiss,
  onDeleted,
}: DeleteResourceModalProps<Input>) {
  const { notify } = useNotifications();

  function confirm(): void {
    mutation.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: successMessage });
        onDismiss();
        onDeleted?.();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`${verb} ${resourceType}`}
      confirmationText={resourceName}
      fieldLabel={`To confirm ${verb === 'Delete' ? 'deletion' : 'this'}, enter "${resourceName}" in the text input field.`}
      confirmLabel={verb}
      loading={mutation.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">{children}</Box>
        {mutation.error && (
          <Alert type="error" header={`Failed to ${verb.toLowerCase()} ${resourceType}`}>
            {mutation.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
