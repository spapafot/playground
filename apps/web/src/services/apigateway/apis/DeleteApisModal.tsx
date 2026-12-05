import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteApis } from '../apigateway-queries';
import type { ApiProtocol } from '../apigateway-types';

const CONFIRMATION_TEXT = 'confirm';

export interface ApiToDelete {
  id: string;
  name: string;
  protocol: ApiProtocol;
}

interface DeleteApisModalProps {
  apis: readonly ApiToDelete[];
  onDismiss: () => void;
  /** Called once at least one API was deleted. */
  onDeleted: () => void;
}

function describeApis(apis: readonly ApiToDelete[]): string {
  return apis.length === 1 ? (apis[0]?.name ?? '') : `${apis.length} APIs`;
}

/** Built without a capture, from console conventions. Mount it only while it is open. */
export function DeleteApisModal({ apis, onDismiss, onDeleted }: DeleteApisModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteApis = useDeleteApis();

  function confirmDelete(): void {
    deleteApis.mutate(
      apis.map(({ id, protocol }) => ({ id, protocol })),
      {
        onSuccess: ({ deletedIds, failures }) => {
          for (const failure of failures) {
            const name = apis.find((api) => api.id === failure.id)?.name ?? failure.id;
            reportError(failure.error, `Failed to delete API ${name}`);
          }
          if (deletedIds.length === 0) return;
          const deletedApis = apis.filter((api) => deletedIds.includes(api.id));
          notify({
            type: 'success',
            content: `Successfully deleted ${deletedApis.length === 1 ? 'API ' : ''}${describeApis(deletedApis)}.`,
          });
          onDeleted();
        },
        onError: (error) => reportError(error, 'Failed to delete APIs'),
        onSettled: onDismiss,
      },
    );
  }

  const isSingle = apis.length === 1;
  return (
    <TypedConfirmationModal
      visible
      title={isSingle ? 'Delete API' : 'Delete APIs'}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, enter "${CONFIRMATION_TEXT}" in the text input field.`}
      confirmLabel="Delete"
      loading={deleteApis.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      {isSingle ? (
        <>
          This will permanently delete the API <b>{describeApis(apis)}</b> with its routes,
          integrations and stages. You can&apos;t undo this action.
        </>
      ) : (
        <>
          This will permanently delete <b>{describeApis(apis)}</b>. You can&apos;t undo this action.
        </>
      )}
    </TypedConfirmationModal>
  );
}
