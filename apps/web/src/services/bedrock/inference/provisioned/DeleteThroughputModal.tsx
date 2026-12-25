import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { useDeleteProvisionedThroughput } from '../inference-queries';
import type { ProvisionedThroughput } from '../inference-types';

interface DeleteThroughputModalProps {
  throughput: ProvisionedThroughput;
  onDismiss: () => void;
  onDeleted: () => void;
}

/** Built without a capture: the docs describe a warning and "Confirm". Mount it while it is open. */
export function DeleteThroughputModal({
  throughput,
  onDismiss,
  onDeleted,
}: DeleteThroughputModalProps) {
  const { notify } = useNotifications();
  const deleteThroughput = useDeleteProvisionedThroughput();

  function confirm(): void {
    deleteThroughput.mutate(throughput.arn, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Provisioned Throughput ${throughput.name} deleted.`,
        });
        onDeleted();
      },
    });
  }

  return (
    <FormModal
      header={`Delete ${throughput.name}?`}
      saveLabel="Confirm"
      saving={deleteThroughput.isPending}
      error={dialogFailure(
        deleteThroughput.error,
        `Failed to delete Provisioned Throughput ${throughput.name}`,
      )}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Alert type="warning">
          Deletion is permanent. You can&apos;t call the model at this throughput any more.
        </Alert>
        {throughput.commitmentTerm !== null && (
          <div>
            On AWS, you can&apos;t delete a Provisioned Throughput with a commitment before its term
            ends. The emulator allows it at any time.
          </div>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
