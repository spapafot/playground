import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { isClusterMember, isReadReplica } from '../databases-format';
import { useDeleteCluster, useDeleteInstance } from '../databases-queries';
import { type DatabaseTarget, type DeleteDatabaseInput, targetId } from '../databases-types';
import {
  defaultFinalSnapshotName,
  SNAPSHOT_NAME_CONSTRAINT,
  validateSnapshotName,
} from './snapshot-name';

export const DELETE_CONFIRMATION_TEXT = 'delete me';

interface DeleteDatabaseModalProps {
  target: DatabaseTarget;
  onDismiss: () => void;
  /** Called once RDS accepted the delete. */
  onDeleted?: () => void;
}

interface DeleteOptions {
  /** A cluster or a standalone instance; RDS takes no final snapshot of members or replicas. */
  offersSnapshot: boolean;
  /** Days of automated backups the delete removes; 0 hides the retain option and acknowledgement. */
  retentionDays: number;
  /** Whether "Retain automated backups" is offered. */
  offersRetainBackups: boolean;
  deletionProtection: boolean;
}

function deleteOptions(target: DatabaseTarget): DeleteOptions {
  if (target.kind === 'cluster') {
    return {
      offersSnapshot: true,
      retentionDays: target.cluster.backupRetentionPeriod,
      // The emulator never leaves a retained cluster backup, whatever DeleteAutomatedBackups says
      offersRetainBackups: false,
      deletionProtection: target.cluster.deletionProtection,
    };
  }
  const { instance } = target;
  const isStandalone = !isClusterMember(instance) && !isReadReplica(instance);
  return {
    offersSnapshot: isStandalone,
    retentionDays: isClusterMember(instance) ? 0 : instance.backupRetentionPeriod,
    offersRetainBackups: true,
    deletionProtection: instance.deletionProtection,
  };
}

/** The console's typed "delete me" dialog, built without a capture. Mount it while open. */
export function DeleteDatabaseModal({ target, onDismiss, onDeleted }: DeleteDatabaseModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteInstance = useDeleteInstance();
  const deleteCluster = useDeleteCluster();
  const id = targetId(target);
  const kindLabel = target.kind === 'cluster' ? 'cluster' : 'instance';
  const options = deleteOptions(target);
  const [createSnapshot, setCreateSnapshot] = useState(options.offersSnapshot);
  const [snapshotName, setSnapshotName] = useState(() => defaultFinalSnapshotName(id));
  const [retainBackups, setRetainBackups] = useState(false);
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [typedText, setTypedText] = useState('');
  const snapshotError =
    options.offersSnapshot && createSnapshot ? validateSnapshotName(snapshotName) : null;
  const needsAcknowledgement = options.retentionDays > 0 && !retainBackups;
  const canDelete =
    !options.deletionProtection &&
    typedText.trim().toLowerCase() === DELETE_CONFIRMATION_TEXT &&
    snapshotError === null &&
    (!needsAcknowledgement || isAcknowledged);
  const isPending = deleteInstance.isPending || deleteCluster.isPending;

  function confirm(): void {
    if (!canDelete || isPending) return;
    const input: DeleteDatabaseInput = {
      finalSnapshotId: options.offersSnapshot && createSnapshot ? snapshotName.trim() : undefined,
      deleteAutomatedBackups: !retainBackups,
    };
    const callbacks = {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleting ${id}.` });
        onDeleted?.();
      },
      onError: (error: ApiError) => reportError(error, `Failed to delete ${id}`),
      onSettled: onDismiss,
    };
    if (target.kind === 'cluster') {
      const memberIds = target.cluster.members.map((member) => member.instanceId);
      deleteCluster.mutate({ id, memberIds, input }, callbacks);
    } else {
      deleteInstance.mutate({ id, input }, callbacks);
    }
  }

  // Lets Enter in the confirmation field delete, like the primary button
  function submit(event: FormEvent): void {
    event.preventDefault();
    confirm();
  }

  return (
    <Modal
      visible
      header={`Delete ${id} ${kindLabel}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!canDelete} loading={isPending} onClick={confirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit}>
        <SpaceBetween size="m">
          {options.deletionProtection && (
            <Alert type="warning">
              Deletion protection is turned on for {id}. To delete it, modify the {kindLabel} and
              turn off deletion protection.
            </Alert>
          )}
          {target.kind === 'cluster' && target.cluster.members.length > 0 && (
            <Box variant="p">
              Deleting the cluster also deletes its DB instances:{' '}
              {target.cluster.members.map((member) => member.instanceId).join(', ')}.
            </Box>
          )}
          {target.kind === 'instance' && target.instance.clusterId && (
            <Box variant="p">
              Deleting {id} removes it from the cluster {target.instance.clusterId}.
            </Box>
          )}
          {options.offersSnapshot && (
            <Checkbox
              checked={createSnapshot}
              description={`Determines whether a final snapshot is created before the DB ${kindLabel} is deleted.`}
              onChange={({ detail }) => setCreateSnapshot(detail.checked)}
            >
              Create final snapshot
            </Checkbox>
          )}
          {options.offersSnapshot && createSnapshot && (
            <FormField
              label="Final snapshot name"
              constraintText={SNAPSHOT_NAME_CONSTRAINT}
              errorText={snapshotError}
            >
              <Input
                value={snapshotName}
                onChange={({ detail }) => setSnapshotName(detail.value)}
              />
            </FormField>
          )}
          {options.offersRetainBackups && options.retentionDays > 0 && (
            <Checkbox
              checked={retainBackups}
              description={`Retains automated backups for ${options.retentionDays} day${options.retentionDays === 1 ? '' : 's'} after deletion.`}
              onChange={({ detail }) => setRetainBackups(detail.checked)}
            >
              Retain automated backups
            </Checkbox>
          )}
          {needsAcknowledgement && (
            <Checkbox
              checked={isAcknowledged}
              onChange={({ detail }) => setIsAcknowledged(detail.checked)}
            >
              I acknowledge that upon {kindLabel} deletion, automated backups, including system
              snapshots and point-in-time recovery, will no longer be available.
            </Checkbox>
          )}
          <FormField
            label={
              <>
                To confirm deletion, type <i>{DELETE_CONFIRMATION_TEXT}</i> into the field.
              </>
            }
          >
            <Input
              value={typedText}
              placeholder={DELETE_CONFIRMATION_TEXT}
              ariaLabel={`To confirm deletion, type ${DELETE_CONFIRMATION_TEXT} into the field.`}
              ariaRequired
              autoComplete={false}
              onChange={({ detail }) => setTypedText(detail.value)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}
