import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { HomeHeader } from '../components/HomeHeader';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { useDatabaseSnapshots, useDeleteDatabaseSnapshot } from '../databases/databases-queries';
import { useDeleteInstanceSnapshot, useInstanceSnapshots } from '../instances/instances-queries';
import { formatLocation, formatTag, matchesFilter } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useRegion } from '../lightsail-queries';
import { useDeleteDiskSnapshot, useDiskSnapshots } from '../storage/storage-queries';
import {
  formatSnapshotSize,
  fromDatabaseSnapshot,
  fromDiskSnapshot,
  fromInstanceSnapshot,
  groupBySource,
  isSnapshotReady,
  matchCountText,
  SNAPSHOT_KIND_ORDER,
  SNAPSHOT_KINDS,
  type SnapshotKind,
  type SnapshotRow,
} from './snapshots-format';
import { useExportSnapshot } from './snapshots-queries';

type OpenModal = { kind: 'export' | 'delete'; snapshot: SnapshotRow } | null;

function searchableTexts(row: SnapshotRow, regionDisplayName: string): string[] {
  return [
    row.name,
    row.sourceName,
    SNAPSHOT_KINDS[row.kind].typeText,
    row.location.regionName,
    row.location.availabilityZone,
    formatLocation(row.location, regionDisplayName),
    ...row.tags.map(formatTag),
  ];
}

/** The captured empty state. */
function NoSnapshots() {
  return (
    <Container>
      <SpaceBetween size="s">
        <Header variant="h2">You have no snapshots</Header>
        <Box variant="p">A snapshot is a backup of a Lightsail instance.</Box>
        <Box variant="p">
          You can create them from the Snapshots tab in an instance management page.
        </Box>
      </SpaceBetween>
    </Container>
  );
}

function ExportModal({ snapshot, onDismiss }: { snapshot: SnapshotRow; onDismiss: () => void }) {
  const exportSnapshot = useExportSnapshot();
  const followLink = useFollowLink();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const result = snapshot.kind === 'instance' ? 'an Amazon Machine Image (AMI)' : 'an EBS volume';

  function confirm(): void {
    exportSnapshot.mutate(snapshot.name, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Exporting ${snapshot.name} to Amazon EC2.`,
          action: (
            <Button href={lightsailPaths.exports} onFollow={followLink}>
              View exports
            </Button>
          ),
        });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, `Failed to export ${snapshot.name}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={`Export ${snapshot.name} to Amazon EC2?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={exportSnapshot.isPending} onClick={confirm}>
                Export
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Lightsail copies the {SNAPSHOT_KINDS[snapshot.kind].typeText} to Amazon EC2 as {result}.
          You can follow the task on the Exports page.
        </Box>
        <Alert type="warning">
          The export record cannot be deleted: Lightsail has no API that removes one, so it stays in
          the emulator until the emulator is recreated.
        </Alert>
      </SpaceBetween>
    </Modal>
  );
}

function DeleteSnapshotModal({
  snapshot,
  onDismiss,
}: {
  snapshot: SnapshotRow;
  onDismiss: () => void;
}) {
  const deleteInstanceSnapshot = useDeleteInstanceSnapshot();
  const deleteDiskSnapshot = useDeleteDiskSnapshot();
  const deleteDatabaseSnapshot = useDeleteDatabaseSnapshot();
  const mutation = {
    instance: deleteInstanceSnapshot,
    disk: deleteDiskSnapshot,
    database: deleteDatabaseSnapshot,
  }[snapshot.kind];
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    mutation.mutate(snapshot.name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the snapshot ${snapshot.name}.` });
        onDismiss();
      },
      onError: (error: ApiError) => {
        reportError(error, `Failed to delete ${snapshot.name}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={`Delete ${snapshot.name}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={mutation.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      Deleting the snapshot <strong>{snapshot.name}</strong> is permanent. Resources created from it
      are kept.
    </Modal>
  );
}

interface SnapshotSectionProps {
  kind: SnapshotKind;
  rows: SnapshotRow[];
  onOpen: (modal: NonNullable<OpenModal>) => void;
}

function SnapshotSection({ kind, rows, onOpen }: SnapshotSectionProps) {
  const navigate = useNavigate();
  const info = SNAPSHOT_KINDS[kind];

  function actionsFor(snapshot: SnapshotRow) {
    const notReady = isSnapshotReady(snapshot)
      ? {}
      : { disabledReason: 'The snapshot is still being created.' };
    return [
      { id: 'create', text: info.createText, disabled: !isSnapshotReady(snapshot), ...notReady },
      ...(info.canExport
        ? [
            {
              id: 'export',
              text: 'Export to Amazon EC2',
              disabled: !isSnapshotReady(snapshot),
              ...notReady,
            },
          ]
        : []),
      { id: 'delete', text: 'Delete' },
    ];
  }

  function onAction(snapshot: SnapshotRow, actionId: string): void {
    if (actionId === 'create') navigate(info.createHref(snapshot.name));
    if (actionId === 'export') onOpen({ kind: 'export', snapshot });
    if (actionId === 'delete') onOpen({ kind: 'delete', snapshot });
  }

  return (
    <Container
      header={
        <Header variant="h2" counter={`(${rows.length})`}>
          {info.title}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {groupBySource(rows).map((group) => (
          <section key={group.sourceName} aria-label={`Snapshots of ${group.sourceName}`}>
            <SpaceBetween size="xs">
              <Header variant="h3">
                {group.sourceHref ? (
                  <RouterLink href={group.sourceHref}>{group.sourceName}</RouterLink>
                ) : (
                  group.sourceName
                )}
              </Header>
              <Table
                variant="embedded"
                items={group.snapshots}
                trackBy="name"
                ariaLabels={{ tableLabel: `${info.title} of ${group.sourceName}` }}
                columnDefinitions={[
                  { id: 'name', header: 'Name', isRowHeader: true, cell: (row) => row.name },
                  {
                    id: 'state',
                    header: 'State',
                    cell: (row) => <ResourceStateIndicator state={row.state} />,
                  },
                  { id: 'size', header: 'Size', cell: (row) => formatSnapshotSize(row.sizeInGb) },
                  {
                    id: 'created',
                    header: 'Created',
                    cell: (row) => formatDateTime(row.createdAt),
                  },
                  {
                    id: 'actions',
                    header: 'Actions',
                    cell: (row) => (
                      <ButtonDropdown
                        variant="inline-icon"
                        ariaLabel={`Actions for ${row.name}`}
                        expandToViewport
                        items={actionsFor(row)}
                        onItemClick={({ detail }) => onAction(row, detail.id)}
                      />
                    ),
                  },
                ]}
              />
            </SpaceBetween>
          </section>
        ))}
      </SpaceBetween>
    </Container>
  );
}

/**
 * Snapshots: the captured empty state, else one section per snapshot type with the snapshots
 * grouped by the resource they were taken of (built without a capture). Each snapshot can
 * create a new resource, be exported to Amazon EC2 (instance and disk snapshots) or be deleted.
 */
export function SnapshotsPage() {
  const [filterText, setFilterText] = useState('');
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const instanceSnapshots = useInstanceSnapshots();
  const diskSnapshots = useDiskSnapshots();
  const databaseSnapshots = useDatabaseSnapshots();
  const region = useRegion();
  const regionDisplayName = region.data?.displayName ?? region.data?.name ?? '';

  const rowsByKind: Record<SnapshotKind, SnapshotRow[]> = {
    instance: (instanceSnapshots.data ?? []).map(fromInstanceSnapshot),
    disk: (diskSnapshots.data ?? []).map(fromDiskSnapshot),
    database: (databaseSnapshots.data ?? []).map(fromDatabaseSnapshot),
  };
  const visibleByKind = Object.fromEntries(
    SNAPSHOT_KIND_ORDER.map((kind) => [
      kind,
      rowsByKind[kind].filter((row) =>
        matchesFilter(filterText, searchableTexts(row, regionDisplayName)),
      ),
    ]),
  ) as Record<SnapshotKind, SnapshotRow[]>;
  const totalCount = SNAPSHOT_KIND_ORDER.reduce((sum, kind) => sum + rowsByKind[kind].length, 0);
  const visibleCount = SNAPSHOT_KIND_ORDER.reduce(
    (sum, kind) => sum + visibleByKind[kind].length,
    0,
  );

  function renderContent() {
    const queries = [
      { query: instanceSnapshots, label: 'instance snapshots' },
      { query: diskSnapshots, label: 'disk snapshots' },
      { query: databaseSnapshots, label: 'database snapshots' },
    ];
    const failed = queries.find(({ query }) => query.error);
    if (failed?.query.error) {
      return (
        <ResourceErrorAlert
          error={failed.query.error}
          resourceLabel={failed.label}
          onRetry={() => void failed.query.refetch()}
        />
      );
    }
    if (queries.some(({ query }) => query.isPending)) {
      return <LoadingState text="Loading snapshots" />;
    }
    if (totalCount === 0) return <NoSnapshots />;
    if (visibleCount === 0) {
      return (
        <Container>
          <EmptyState
            title="No matches"
            description="No snapshot matches the filter."
            action={<Button onClick={() => setFilterText('')}>Clear filter</Button>}
          />
        </Container>
      );
    }
    return (
      <SpaceBetween size="l">
        {SNAPSHOT_KIND_ORDER.filter((kind) => visibleByKind[kind].length > 0).map((kind) => (
          <SnapshotSection
            key={kind}
            kind={kind}
            rows={visibleByKind[kind]}
            onOpen={setOpenModal}
          />
        ))}
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout
      header={
        <HomeHeader
          filterText={filterText}
          onFilterChange={setFilterText}
          countText={matchCountText(visibleCount)}
        />
      }
    >
      {renderContent()}
      {openModal?.kind === 'export' && (
        <ExportModal snapshot={openModal.snapshot} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteSnapshotModal snapshot={openModal.snapshot} onDismiss={() => setOpenModal(null)} />
      )}
    </ContentLayout>
  );
}
