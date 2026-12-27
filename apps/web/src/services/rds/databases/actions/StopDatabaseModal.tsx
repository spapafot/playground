import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useStopCluster, useStopInstance } from '../databases-queries';
import { type DatabaseTarget, targetId } from '../databases-types';
import {
  defaultStopSnapshotName,
  SNAPSHOT_NAME_CONSTRAINT,
  validateSnapshotName,
} from './snapshot-name';

interface StopDatabaseModalProps {
  target: DatabaseTarget;
  onDismiss: () => void;
}

/** "Stop temporarily", built without a capture. Mount it only while it is open. */
export function StopDatabaseModal({ target, onDismiss }: StopDatabaseModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const stopInstance = useStopInstance();
  const stopCluster = useStopCluster();
  const id = targetId(target);
  const isInstance = target.kind === 'instance';
  const noun = isInstance ? 'DB instance' : 'DB cluster';
  const [saveSnapshot, setSaveSnapshot] = useState(false);
  const [snapshotName, setSnapshotName] = useState(() => defaultStopSnapshotName(id, new Date()));
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const snapshotError = saveSnapshot ? validateSnapshotName(snapshotName) : null;
  const isPending = stopInstance.isPending || stopCluster.isPending;

  function confirm(): void {
    const callbacks = {
      onSuccess: () => notify({ type: 'success', content: `Stopping ${id}.` }),
      onError: (error: ApiError) => reportError(error, `Failed to stop ${id}`),
      onSettled: onDismiss,
    };
    if (isInstance) {
      stopInstance.mutate(
        { id, snapshotId: saveSnapshot ? snapshotName.trim() : undefined },
        callbacks,
      );
    } else {
      stopCluster.mutate(id, callbacks);
    }
  }

  return (
    <Modal
      visible
      header={`Stop ${noun} temporarily?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!isAcknowledged || snapshotError !== null}
                loading={isPending}
                onClick={confirm}
              >
                Stop temporarily
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          You can stop a {noun} for up to 7 days. If you don&apos;t start it after 7 days, it&apos;s
          started automatically.
        </Box>
        {isInstance && (
          <Checkbox
            checked={saveSnapshot}
            onChange={({ detail }) => setSaveSnapshot(detail.checked)}
          >
            Save a snapshot of the DB instance before stopping
          </Checkbox>
        )}
        {isInstance && saveSnapshot && (
          <FormField
            label="Snapshot name"
            constraintText={SNAPSHOT_NAME_CONSTRAINT}
            errorText={snapshotError}
          >
            <Input value={snapshotName} onChange={({ detail }) => setSnapshotName(detail.value)} />
          </FormField>
        )}
        <Checkbox
          checked={isAcknowledged}
          onChange={({ detail }) => setIsAcknowledged(detail.checked)}
        >
          I acknowledge that the {noun} will restart automatically after 7 days.
        </Checkbox>
      </SpaceBetween>
    </Modal>
  );
}
