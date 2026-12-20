import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useDeleteKeyMaterial, useRotateKeyNow } from '../kms-queries';

interface DeleteKeyMaterialModalProps {
  keyId: string;
  /** Undefined deletes the current key material. */
  keyMaterialId?: string;
  /** Deleting the current material leaves the key Pending import. */
  isCurrent: boolean;
  onDismiss: () => void;
}

/** Built without a capture. */
export function DeleteKeyMaterialModal({
  keyId,
  keyMaterialId,
  isCurrent,
  onDismiss,
}: DeleteKeyMaterialModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteKeyMaterial = useDeleteKeyMaterial(keyId);
  const [confirmed, setConfirmed] = useState(false);

  function confirm(): void {
    deleteKeyMaterial.mutate(keyMaterialId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the key material of ${keyId}.` });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, 'Failed to delete key material');
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Delete key material"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!confirmed}
              loading={deleteKeyMaterial.isPending}
              onClick={confirm}
            >
              Delete key material
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          {isCurrent
            ? 'The key becomes unusable and its status becomes Pending import. To use it again, import the same key material.'
            : 'Data encrypted under this key material cannot be decrypted until you import it again.'}
        </Box>
        {keyMaterialId && (
          <Box variant="p">
            Key material ID: <Box variant="code">{keyMaterialId}</Box>
          </Box>
        )}
        <Checkbox checked={confirmed} onChange={({ detail }) => setConfirmed(detail.checked)}>
          Confirm that you want to delete this key material.
        </Checkbox>
      </SpaceBetween>
    </Modal>
  );
}

/** Rotation to imported key material that is pending rotation. Built without a capture. */
export function RotateToNewMaterialModal({
  keyId,
  onDismiss,
}: {
  keyId: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const rotateNow = useRotateKeyNow(keyId);

  function confirm(): void {
    rotateNow.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Started the rotation of ${keyId}.` });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, 'Failed to rotate the key');
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Rotate key material now"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={rotateNow.isPending} onClick={confirm}>
              Rotate now
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      The key material pending rotation becomes the current key material. Data encrypted under the
      earlier key material can still be decrypted.
    </Modal>
  );
}
