import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { formatStorage } from '../../lightsail-format';
import { lightsailPaths } from '../../lightsail-paths';
import { resourceNameError } from '../create/create-instance-model';
import { orDash, SNAPSHOT_HOURS } from '../instances-format';
import {
  useAutoSnapshots,
  useCreateInstanceSnapshot,
  useDeleteInstanceSnapshot,
  useInstanceSnapshots,
  useSetAutoSnapshot,
} from '../instances-queries';
import type { InstanceDetail, InstanceSnapshotSummary } from '../instances-types';

const AUTO_SNAPSHOT_ADD_ON = 'AutoSnapshot';
const DEFAULT_SNAPSHOT_TIME = '06:00';
const HOUR_OPTIONS = SNAPSHOT_HOURS.map((hour) => ({ value: hour, label: `${hour} UTC` }));

function AutomaticSnapshots({ instance }: { instance: InstanceDetail }) {
  const autoSnapshots = useAutoSnapshots(instance.name);
  const setAutoSnapshot = useSetAutoSnapshot();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const addOn = instance.addOns.find(
    (candidate) => candidate.name === AUTO_SNAPSHOT_ADD_ON && candidate.status === 'Enabled',
  );
  const timeOfDay = addOn?.snapshotTimeOfDay ?? DEFAULT_SNAPSHOT_TIME;

  function save(enabled: boolean, snapshotTimeOfDay: string): void {
    setAutoSnapshot.mutate(
      { name: instance.name, setting: enabled ? { enabled, snapshotTimeOfDay } : { enabled } },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: enabled
              ? `Automatic snapshots of ${instance.name} run daily at ${snapshotTimeOfDay} UTC.`
              : `Turned off automatic snapshots of ${instance.name}.`,
          }),
        onError: (error) => reportError(error, 'Failed to change the automatic snapshots'),
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Automatic snapshots run on a daily schedule to create a backup image of your instance and attached disks."
          >
            Automatic snapshots
          </Header>
        }
      >
        <SpaceBetween size="m">
          <Toggle
            checked={addOn !== undefined}
            disabled={setAutoSnapshot.isPending}
            onChange={({ detail }) => save(detail.checked, timeOfDay)}
          >
            {addOn ? 'Automatic snapshots are on' : 'Automatic snapshots are off'}
          </Toggle>
          {addOn && (
            <FormField
              label="Snapshot time"
              description="The hour of the day, in UTC, when the daily snapshot starts."
            >
              <Select
                selectedOption={HOUR_OPTIONS.find((option) => option.value === timeOfDay) ?? null}
                onChange={({ detail }) =>
                  save(true, detail.selectedOption.value ?? DEFAULT_SNAPSHOT_TIME)
                }
                options={HOUR_OPTIONS}
                disabled={setAutoSnapshot.isPending}
                ariaLabel="Snapshot time"
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      <Table
        items={autoSnapshots.data ?? []}
        loading={autoSnapshots.isPending}
        loadingText="Loading automatic snapshots"
        trackBy="date"
        header={
          <Header
            variant="h2"
            counter={autoSnapshots.data ? `(${autoSnapshots.data.length})` : undefined}
          >
            Automatic snapshot history
          </Header>
        }
        columnDefinitions={[
          { id: 'date', header: 'Date', cell: (snapshot) => snapshot.date, isRowHeader: true },
          {
            id: 'createdAt',
            header: 'Created',
            cell: (snapshot) => formatDateTime(snapshot.createdAt),
          },
          {
            id: 'status',
            header: 'Status',
            cell: (snapshot) => <ResourceStateIndicator state={snapshot.status} />,
          },
        ]}
        empty={
          autoSnapshots.error ? (
            <ResourceErrorAlert
              error={autoSnapshots.error}
              resourceLabel="automatic snapshots"
              onRetry={() => void autoSnapshots.refetch()}
            />
          ) : (
            <EmptyState
              title="No automatic snapshots"
              description="Automatic snapshots appear here once the daily schedule has run."
            />
          )
        }
      />
    </SpaceBetween>
  );
}

interface CreateSnapshotModalProps {
  instanceName: string;
  onDismiss: () => void;
}

function CreateSnapshotModal({ instanceName, onDismiss }: CreateSnapshotModalProps) {
  const [snapshotName, setSnapshotName] = useState(`${instanceName}-${Date.now()}`);
  const [isSubmitted, setSubmitted] = useState(false);
  const createSnapshot = useCreateInstanceSnapshot();
  const { notify } = useNotifications();
  const nameError = resourceNameError(snapshotName, 'Enter a snapshot name.');

  function confirm(): void {
    setSubmitted(true);
    if (nameError) return;
    createSnapshot.mutate(
      { instanceName, snapshotName: snapshotName.trim() },
      {
        onSuccess: (snapshot) => {
          notify({ type: 'success', content: `Creating the snapshot ${snapshot.name}.` });
          onDismiss();
        },
      },
    );
  }

  return (
    <Modal
      visible
      header="Create snapshot"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={createSnapshot.isPending} onClick={confirm}>
              Create
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          A snapshot is a backup of the instance&apos;s system disk and attached disks. You can
          create new instances from it.
        </Box>
        <FormField
          label="Snapshot name"
          constraintText="Letters, numbers, underscores and hyphens."
          errorText={isSubmitted ? nameError : (createSnapshot.error?.message ?? null)}
        >
          <Input
            value={snapshotName}
            onChange={({ detail }) => setSnapshotName(detail.value)}
            ariaLabel="Snapshot name"
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}

function ManualSnapshots({ instanceName }: { instanceName: string }) {
  const snapshots = useInstanceSnapshots();
  const deleteSnapshot = useDeleteInstanceSnapshot();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const items = (snapshots.data ?? []).filter(
    (snapshot) => snapshot.fromInstanceName === instanceName,
  );
  const selected = items.find((snapshot) => snapshot.name === selectedName);

  function confirmDelete(): void {
    if (deletingName === null) return;
    deleteSnapshot.mutate(deletingName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the snapshot ${deletingName}.` });
        setSelectedName(null);
        setDeletingName(null);
      },
      onError: (error) => {
        reportError(error, `Failed to delete ${deletingName}`);
        setDeletingName(null);
      },
    });
  }

  return (
    <>
      <Table<InstanceSnapshotSummary>
        items={items}
        loading={snapshots.isPending}
        loadingText="Loading snapshots"
        trackBy="name"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Snapshot selection',
          itemSelectionLabel: (_selection, snapshot) => `Select ${snapshot.name}`,
          tableLabel: 'Manual snapshots',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${items.length})`}
            description="Snapshots you create of this instance. Create new instances from an available snapshot."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => setDeletingName(selected?.name ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={selected?.state !== 'available'}
                  onClick={() =>
                    selected && navigate(lightsailPaths.createInstanceFrom(selected.name))
                  }
                >
                  Create new instance
                </Button>
                <Button variant="primary" onClick={() => setIsCreating(true)}>
                  Create snapshot
                </Button>
              </SpaceBetween>
            }
          >
            Manual snapshots
          </Header>
        }
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (snapshot) => snapshot.name, isRowHeader: true },
          {
            id: 'createdAt',
            header: 'Created',
            cell: (snapshot) => formatDateTime(snapshot.createdAt),
          },
          {
            id: 'size',
            header: 'Size',
            cell: (snapshot) =>
              snapshot.sizeInGb === null ? orDash(null) : formatStorage(snapshot.sizeInGb),
          },
          {
            id: 'state',
            header: 'State',
            cell: (snapshot) => <ResourceStateIndicator state={snapshot.state} />,
          },
        ]}
        empty={
          snapshots.error ? (
            <ResourceErrorAlert
              error={snapshots.error}
              resourceLabel="snapshots"
              onRetry={() => void snapshots.refetch()}
            />
          ) : (
            <EmptyState
              title="No snapshots"
              description="You have not created a snapshot of this instance."
              action={<Button onClick={() => setIsCreating(true)}>Create snapshot</Button>}
            />
          )
        }
      />
      {isCreating && (
        <CreateSnapshotModal instanceName={instanceName} onDismiss={() => setIsCreating(false)} />
      )}
      {deletingName !== null && (
        <Modal
          visible
          header={`Delete ${deletingName}?`}
          onDismiss={() => setDeletingName(null)}
          footer={
            <Box float="right">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={() => setDeletingName(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  loading={deleteSnapshot.isPending}
                  onClick={confirmDelete}
                >
                  Delete
                </Button>
              </SpaceBetween>
            </Box>
          }
        >
          Deleting <strong>{deletingName}</strong> is permanent. Instances created from it are kept.
        </Modal>
      )}
    </>
  );
}

/**
 * Snapshots (built without a capture): automatic snapshots on or off with their daily hour and
 * history, then this instance's manual snapshots with Create snapshot, Create new instance and
 * Delete.
 */
export function SnapshotsTab({ instance }: { instance: InstanceDetail }) {
  return (
    <SpaceBetween size="l">
      <AutomaticSnapshots instance={instance} />
      <ManualSnapshots instanceName={instance.name} />
    </SpaceBetween>
  );
}
