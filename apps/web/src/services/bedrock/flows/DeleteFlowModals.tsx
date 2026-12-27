import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteFlow, useDeleteFlowAlias, useDeleteFlowVersion } from './flow-queries';
import type { FlowAlias } from './flow-types';

// The word that the AWS documentation names for flows, versions and aliases
const CONFIRMATION_TEXT = 'delete';

interface DeleteModalProps {
  onDismiss: () => void;
  onDeleted?: () => void;
}

interface TypedDeleteModalProps extends DeleteModalProps {
  /** "flow", "version" or "alias". */
  kind: string;
  /** What the flash message calls the deleted thing. */
  label: string;
  id: string;
  mutation: UseMutationResult<void, ApiError, string>;
  children: ReactNode;
}

function TypedDeleteModal({
  kind,
  label,
  id,
  mutation,
  children,
  onDismiss,
  onDeleted,
}: TypedDeleteModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirmDelete(): void {
    mutation.mutate(id, {
      onSuccess: () => {
        notify({ type: 'success', content: `${label} deleted.` });
        onDeleted?.();
      },
      onError: (error) => reportError(error, `Failed to delete ${kind}`),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${kind}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={mutation.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {children}
    </TypedConfirmationModal>
  );
}

interface FlowProps {
  flow: { id: string; name: string };
}

export function DeleteFlowModal({ flow, ...props }: FlowProps & DeleteModalProps) {
  return (
    <TypedDeleteModal
      kind="flow"
      label={`Flow ${flow.name}`}
      id={flow.id}
      mutation={useDeleteFlow()}
      {...props}
    >
      {`Deleting ${flow.name} also deletes all its versions and aliases. Applications that use the flow get errors. You can't undo this action.`}
    </TypedDeleteModal>
  );
}

export function DeleteFlowVersionModal({
  flow,
  version,
  ...props
}: FlowProps & { version: string } & DeleteModalProps) {
  return (
    <TypedDeleteModal
      kind="version"
      label={`Version ${version} of ${flow.name}`}
      id={version}
      mutation={useDeleteFlowVersion(flow.id)}
      {...props}
    >
      {`Deletes version ${version} of ${flow.name}. You can't delete a version that an alias points to. You can't undo this action.`}
    </TypedDeleteModal>
  );
}

export function DeleteFlowAliasModal({
  flow,
  alias,
  ...props
}: FlowProps & { alias: FlowAlias } & DeleteModalProps) {
  return (
    <TypedDeleteModal
      kind="alias"
      label={`Alias ${alias.name}`}
      id={alias.id}
      mutation={useDeleteFlowAlias(flow.id)}
      {...props}
    >
      {`Applications that call ${flow.name} through the alias ${alias.name} get errors. Version ${alias.version} stays. You can't undo this action.`}
    </TypedDeleteModal>
  );
}
