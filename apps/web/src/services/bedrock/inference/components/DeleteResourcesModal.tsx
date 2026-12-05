import { TypedConfirmationModal } from '../../../../components/TypedConfirmationModal';
import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { BatchActionResult } from '../inference-types';

const CONFIRMATION_TEXT = 'delete';

export interface ResourceToDelete {
  /** What the API addresses the resource by: a profile id or a router ARN. */
  key: string;
  name: string;
}

interface DeleteResourcesModalProps {
  resources: readonly ResourceToDelete[];
  /** Singular and plural, for example ["inference profile", "inference profiles"]. */
  labels: readonly [string, string];
  /** Sentence-case title word, for example "Inference profile". */
  title: string;
  isDeleting: boolean;
  deleteResources: (keys: string[]) => Promise<BatchActionResult>;
  onDismiss: () => void;
  /** Called once at least one resource was deleted. */
  onDeleted: () => void;
}

function describe(resources: readonly ResourceToDelete[], labels: readonly [string, string]) {
  return resources.length === 1 ? (resources[0]?.name ?? '') : `${resources.length} ${labels[1]}`;
}

/**
 * Built without a capture: the console's typed confirmation "delete" for one or several
 * resources, with one error message per resource that failed. Mount it only while it is open.
 */
export function DeleteResourcesModal({
  resources,
  labels,
  title,
  isDeleting,
  deleteResources,
  onDismiss,
  onDeleted,
}: DeleteResourcesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();

  async function confirmDelete(): Promise<void> {
    let result: BatchActionResult;
    try {
      result = await deleteResources(resources.map((resource) => resource.key));
    } catch (error) {
      reportError(error as ApiError, `Failed to delete ${labels[1]}`);
      onDismiss();
      return;
    }
    for (const failure of result.failures) {
      const name = resources.find((resource) => resource.key === failure.id)?.name ?? failure.id;
      reportError(failure.error, `Failed to delete ${labels[0]} ${name}`);
    }
    const deleted = resources.filter((resource) => result.succeeded.includes(resource.key));
    if (deleted.length > 0) {
      notify({
        type: 'success',
        content:
          deleted.length === 1
            ? `${title} ${deleted[0]?.name ?? ''} deleted.`
            : `${deleted.length} ${labels[1]} deleted.`,
      });
      onDeleted();
    }
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete ${describe(resources, labels)}?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={isDeleting}
      onConfirm={() => void confirmDelete()}
      onDismiss={onDismiss}
    >
      {resources.length === 1 ? (
        <>
          Delete the {labels[0]} <b>{describe(resources, labels)}</b>? You can&apos;t undo this
          action.
        </>
      ) : (
        <>
          Delete <b>{describe(resources, labels)}</b>? You can&apos;t undo this action.
        </>
      )}
    </TypedConfirmationModal>
  );
}
