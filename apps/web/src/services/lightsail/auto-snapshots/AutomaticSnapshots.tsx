import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { useAutoSnapshots, useSetAutoSnapshot } from './auto-snapshots-queries';
import type { AutoSnapshot, AutoSnapshotSource, LightsailAddOn } from './auto-snapshots-types';
import { DeleteAutoSnapshotModal, KeepSnapshotModal } from './AutoSnapshotModals';
import { DEFAULT_SNAPSHOT_TIME, SnapshotTimeField } from './SnapshotTimeField';

const AUTO_SNAPSHOT_ADD_ON = 'AutoSnapshot';

interface AutomaticSnapshotsProps {
  source: AutoSnapshotSource;
  addOns: readonly LightsailAddOn[];
  /** What a snapshot of this kind of resource holds. */
  description: string;
  /** Why they can't be turned on. They can still be turned off. */
  unavailableReason?: string;
}

function AutomaticSnapshotSetting({
  source,
  addOns,
  description,
  unavailableReason,
  onTurnedOn,
}: AutomaticSnapshotsProps & { onTurnedOn: () => void }) {
  const setAutoSnapshot = useSetAutoSnapshot(source);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const addOn = addOns.find((candidate) => candidate.name === AUTO_SNAPSHOT_ADD_ON);
  const loaded = {
    enabled: addOn?.status === 'Enabled',
    snapshotTimeOfDay: addOn?.snapshotTimeOfDay ?? null,
  };
  const timeOfDay = loaded.snapshotTimeOfDay ?? DEFAULT_SNAPSHOT_TIME;

  function save(enabled: boolean, snapshotTimeOfDay: string): void {
    setAutoSnapshot.mutate(enabled ? { enabled, snapshotTimeOfDay, loaded } : { enabled, loaded }, {
      onSuccess: () => {
        if (enabled && !loaded.enabled) onTurnedOn();
        notify({
          type: 'success',
          content: enabled
            ? `Automatic snapshots of ${source.name} run daily at ${snapshotTimeOfDay} UTC.`
            : `Turned off automatic snapshots of ${source.name}.`,
        });
      },
      onError: (error) => reportError(error, 'Failed to change the automatic snapshots'),
    });
  }

  return (
    <Container
      header={
        <Header variant="h2" description={description}>
          Automatic snapshots
        </Header>
      }
    >
      <SpaceBetween size="m">
        <DoubleClickGuard>
          <Toggle
            checked={loaded.enabled}
            disabled={setAutoSnapshot.isPending || (!loaded.enabled && Boolean(unavailableReason))}
            description={unavailableReason}
            onChange={({ detail }) => save(detail.checked, timeOfDay)}
          >
            {loaded.enabled ? 'Automatic snapshots are on' : 'Automatic snapshots are off'}
          </Toggle>
        </DoubleClickGuard>
        {loaded.enabled && (
          <SnapshotTimeField
            value={timeOfDay}
            onChange={(snapshotTimeOfDay) => save(true, snapshotTimeOfDay)}
            disabled={setAutoSnapshot.isPending}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

type OpenDialog = { action: 'keep' | 'delete'; date: string };

interface AutomaticSnapshotHistoryProps {
  source: AutoSnapshotSource;
  autoSnapshots: ReturnType<typeof useAutoSnapshots>;
}

function AutomaticSnapshotHistory({ source, autoSnapshots }: AutomaticSnapshotHistoryProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const items = autoSnapshots.data ?? [];
  const selected = items.find((snapshot) => snapshot.date === selectedDate);

  function openDialog(action: OpenDialog['action']): void {
    if (selected) setDialog({ action, date: selected.date });
  }

  return (
    <>
      <Table<AutoSnapshot>
        items={items}
        loading={autoSnapshots.isPending}
        loadingText="Loading automatic snapshots"
        trackBy="date"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedDate(detail.selectedItems[0]?.date ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Automatic snapshot selection',
          itemSelectionLabel: (_selection, snapshot) => `Select ${snapshot.date}`,
          tableLabel: 'Automatic snapshot history',
        }}
        header={
          <Header
            variant="h2"
            counter={autoSnapshots.data ? `(${items.length})` : undefined}
            description="Lightsail stores the latest seven. Keep one to use it for longer, or to create from it."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => openDialog('delete')}>
                  Delete snapshot
                </Button>
                <Button
                  disabled={selected?.status !== 'Success'}
                  onClick={() => openDialog('keep')}
                >
                  Keep snapshot
                </Button>
              </SpaceBetween>
            }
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
      {dialog?.action === 'keep' && (
        <KeepSnapshotModal source={source} date={dialog.date} onDismiss={() => setDialog(null)} />
      )}
      {dialog?.action === 'delete' && (
        <DeleteAutoSnapshotModal
          source={source}
          date={dialog.date}
          onDismiss={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** Automatic snapshots of an instance or a disk: on or off, the daily hour, and what was taken. */
export function AutomaticSnapshots(props: AutomaticSnapshotsProps) {
  const { source } = props;
  const [isAwaitingFirst, setAwaitingFirst] = useState(false);
  const autoSnapshots = useAutoSnapshots(source, isAwaitingFirst);
  // Once it is there, stop the extra polling
  if (isAwaitingFirst && autoSnapshots.data?.length) setAwaitingFirst(false);

  return (
    <SpaceBetween size="l">
      <AutomaticSnapshotSetting {...props} onTurnedOn={() => setAwaitingFirst(true)} />
      <AutomaticSnapshotHistory source={source} autoSnapshots={autoSnapshots} />
    </SpaceBetween>
  );
}
