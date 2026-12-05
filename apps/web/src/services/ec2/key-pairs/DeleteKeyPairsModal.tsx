import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteKeyPairs } from './key-pairs-queries';
import type { KeyPairSummary } from './key-pair-types';

const CONFIRMATION_TEXT = 'Delete';

interface DeleteKeyPairsModalProps {
  keyPairs: readonly KeyPairSummary[];
  onDismiss: () => void;
  onDeleted: (keyPairIds: string[]) => void;
}

/** Delete one or more key pairs; mount it only while it is open. */
export function DeleteKeyPairsModal({ keyPairs, onDismiss, onDeleted }: DeleteKeyPairsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteKeyPairs = useDeleteKeyPairs();
  const [first] = keyPairs;
  const isSingle = keyPairs.length === 1 && first !== undefined;

  function confirmDelete(): void {
    deleteKeyPairs.mutate(keyPairs, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          notify({
            type: 'success',
            content:
              succeeded.length === 1
                ? `Successfully deleted key pair ${succeeded[0]?.keyName}.`
                : `Successfully deleted ${succeeded.length} key pairs.`,
          });
          onDeleted(succeeded.map((keyPair) => keyPair.keyPairId));
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to delete key pair ${item.keyName}`);
        }
      },
      onError: (error) => reportError(error, 'Failed to delete key pairs'),
      onSettled: onDismiss,
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title={isSingle ? `Delete ${first.keyName}?` : `Delete ${keyPairs.length} key pairs?`}
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field.`}
      confirmLabel="Delete"
      loading={deleteKeyPairs.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        {!isSingle && (
          <ul>
            {keyPairs.map((keyPair) => (
              <li key={keyPair.keyPairId}>{keyPair.keyName}</li>
            ))}
          </ul>
        )}
        <Box variant="p">
          This action can&apos;t be undone. Instances that use the key pair keep it; you can&apos;t
          use it to launch new instances.
        </Box>
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
