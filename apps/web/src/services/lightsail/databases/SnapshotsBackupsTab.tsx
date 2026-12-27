import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatStorage } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { CreateSnapshotModal } from './CreateSnapshotModal';
import { backupWindowError, maintenanceWindowError } from './databases-format';
import {
  useDatabaseSnapshots,
  useDeleteDatabaseSnapshot,
  useUpdateDatabase,
  type UpdateDatabaseVariables,
} from './databases-queries';
import type { DatabaseSnapshotSummary, DatabaseSummary } from './databases-types';
import { EditWindowModal } from './EditWindowModal';

type OpenModal = 'backup-window' | 'maintenance-window' | 'create-snapshot';

function withUtc(window: string | null): string {
  return window ? `${window} UTC` : EMPTY_VALUE;
}

interface DeleteSnapshotModalProps {
  snapshotName: string;
  onClose: () => void;
}

function DeleteSnapshotModal({ snapshotName, onClose }: DeleteSnapshotModalProps) {
  const deleteSnapshot = useDeleteDatabaseSnapshot();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    deleteSnapshot.mutate(snapshotName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully deleted snapshot ${snapshotName}.` });
        onClose();
      },
      onError: (error) => reportError(error, `Failed to delete snapshot ${snapshotName}`),
    });
  }

  return (
    <Modal
      visible
      header={`Delete snapshot ${snapshotName}?`}
      onDismiss={onClose}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onClose}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteSnapshot.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <Box variant="p">
        Deleting <strong>{snapshotName}</strong> is permanent and cannot be undone.
      </Box>
    </Modal>
  );
}

/**
 * The Snapshots & backups tab (built without a capture): automatic backups and their window,
 * the maintenance window (the RDS console groups the two), and the database's manual snapshots.
 * Point-in-time restore is left out: the emulator refuses it.
 */
export function SnapshotsBackupsTab({ database }: { database: DatabaseSummary }) {
  const [openModal, setOpenModal] = useState<OpenModal | null>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const [selected, setSelected] = useState<DatabaseSnapshotSummary | null>(null);
  const navigate = useNavigate();
  const snapshots = useDatabaseSnapshots();
  const updateDatabase = useUpdateDatabase();
  const { notify } = useNotifications();
  const reportError = useReportError();

  const ownSnapshots = (snapshots.data ?? []).filter(
    (snapshot) => snapshot.fromDatabaseName === database.name,
  );
  const selectedSnapshot = ownSnapshots.find((snapshot) => snapshot.name === selected?.name);

  function update(changes: UpdateDatabaseVariables['changes'], successText: string): void {
    updateDatabase.mutate(
      { name: database.name, changes },
      {
        onSuccess: () => {
          notify({ type: 'success', content: successText });
          setOpenModal(null);
        },
        onError: (error) => reportError(error, `Failed to update ${database.name}`),
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Automatic backups run every day in the preferred backup window."
            actions={
              <Button onClick={() => setOpenModal('backup-window')}>Edit backup window</Button>
            }
          >
            Automatic backups
          </Header>
        }
      >
        <SpaceBetween size="l">
          <DoubleClickGuard>
            <Toggle
              checked={database.backupRetentionEnabled}
              disabled={updateDatabase.isPending}
              onChange={({ detail }) =>
                update(
                  { backupRetentionEnabled: detail.checked },
                  `Automatic backups of ${database.name} are ${detail.checked ? 'on' : 'off'}.`,
                )
              }
            >
              Automatic backups
            </Toggle>
          </DoubleClickGuard>
          <KeyValuePairs
            columns={2}
            items={[
              { label: 'Preferred backup window', value: withUtc(database.preferredBackupWindow) },
              {
                label: 'Latest restorable time',
                value: formatDateTime(database.latestRestorableTime),
              },
            ]}
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Lightsail applies maintenance, such as engine patches, in the preferred maintenance window."
            actions={
              <Button onClick={() => setOpenModal('maintenance-window')}>
                Edit maintenance window
              </Button>
            }
          >
            Maintenance
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            {
              label: 'Preferred maintenance window',
              value: withUtc(database.preferredMaintenanceWindow),
            },
          ]}
        />
      </Container>
      {snapshots.error ? (
        <ResourceErrorAlert
          error={snapshots.error}
          resourceLabel="snapshots"
          onRetry={() => void snapshots.refetch()}
        />
      ) : (
        <Table
          items={ownSnapshots}
          trackBy="name"
          selectionType="single"
          selectedItems={selectedSnapshot ? [selectedSnapshot] : []}
          onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0] ?? null)}
          ariaLabels={{
            selectionGroupLabel: 'Manual snapshots',
            itemSelectionLabel: (_selection, snapshot) => `Select ${snapshot.name}`,
          }}
          loading={snapshots.isPending}
          loadingText="Loading snapshots"
          header={
            <Header
              variant="h2"
              counter={`(${ownSnapshots.length})`}
              description="Manual snapshots keep a copy of the database until you delete them."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!selectedSnapshot}
                    onClick={() => setDeletingName(selectedSnapshot?.name ?? null)}
                  >
                    Delete
                  </Button>
                  <Button
                    disabled={selectedSnapshot?.state !== 'available'}
                    onClick={() =>
                      selectedSnapshot &&
                      navigate(lightsailPaths.createDatabaseFrom(selectedSnapshot.name))
                    }
                  >
                    Create new database
                  </Button>
                  <Button variant="primary" onClick={() => setOpenModal('create-snapshot')}>
                    Create snapshot
                  </Button>
                </SpaceBetween>
              }
            >
              Manual snapshots
            </Header>
          }
          columnDefinitions={[
            { id: 'name', header: 'Name', cell: (snapshot) => snapshot.name },
            {
              id: 'created',
              header: 'Created',
              cell: (snapshot) => formatDateTime(snapshot.createdAt),
            },
            {
              id: 'size',
              header: 'Size',
              cell: (snapshot) =>
                snapshot.sizeInGb === null ? EMPTY_VALUE : formatStorage(snapshot.sizeInGb),
            },
            {
              id: 'state',
              header: 'State',
              cell: (snapshot) => <ResourceStateIndicator state={snapshot.state} />,
            },
          ]}
          empty={
            <EmptyState
              title="No snapshots"
              description="Create a snapshot to keep a copy of this database."
              action={
                <Button onClick={() => setOpenModal('create-snapshot')}>Create snapshot</Button>
              }
            />
          }
        />
      )}
      {openModal === 'backup-window' && (
        <EditWindowModal
          title="Edit backup window"
          label="Preferred backup window"
          constraintText="hh24:mi-hh24:mi in UTC, at least 30 minutes, for example 03:00-03:30. It can't overlap the maintenance window."
          initialValue={database.preferredBackupWindow ?? ''}
          validate={backupWindowError}
          isSaving={updateDatabase.isPending}
          onSave={(preferredBackupWindow) =>
            update(
              { preferredBackupWindow },
              `The backup window of ${database.name} is ${preferredBackupWindow} UTC.`,
            )
          }
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'maintenance-window' && (
        <EditWindowModal
          title="Edit maintenance window"
          label="Preferred maintenance window"
          constraintText="ddd:hh24:mi-ddd:hh24:mi in UTC, for example Tue:11:30-Tue:12:00."
          initialValue={database.preferredMaintenanceWindow ?? ''}
          validate={maintenanceWindowError}
          isSaving={updateDatabase.isPending}
          onSave={(preferredMaintenanceWindow) =>
            update(
              { preferredMaintenanceWindow },
              `The maintenance window of ${database.name} is ${preferredMaintenanceWindow} UTC.`,
            )
          }
          onClose={() => setOpenModal(null)}
        />
      )}
      {openModal === 'create-snapshot' && (
        <CreateSnapshotModal databaseName={database.name} onClose={() => setOpenModal(null)} />
      )}
      {deletingName !== null && (
        <DeleteSnapshotModal
          snapshotName={deletingName}
          onClose={() => {
            setDeletingName(null);
            setSelected(null);
          }}
        />
      )}
    </SpaceBetween>
  );
}
