import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { formatValue, formatYesNo } from './backups-format';
import { useAutomatedBackups, useDeleteInstanceAutomatedBackup } from './backups-queries';
import type { AutomatedBackup } from './backups-types';
import {
  DELETE_CONFIRMATION_LABEL,
  DELETE_CONFIRMATION_TEXT,
} from './components/DeleteSnapshotsModal';

const TAB_PARAM = 'tab';
const CLUSTER_DELETE_UNSUPPORTED =
  'The emulator does not implement DeleteDBClusterAutomatedBackup.';

type BackupsTabId = 'current-region' | 'retained';

interface TabSettings {
  status: string;
  title: string;
  filterLabel: string;
  empty: string;
}

const TABS: Record<BackupsTabId, TabSettings> = {
  'current-region': {
    status: 'active',
    title: 'Current Region backups',
    filterLabel: 'Filter by current region backups',
    empty: 'No current region backups found',
  },
  retained: {
    status: 'retained',
    title: 'Retained backups',
    filterLabel: 'Filter by retained backups',
    empty: 'No retained backups found',
  },
};

function backupKey(backup: AutomatedBackup): string {
  return `${backup.kind}:${backup.resourceId}`;
}

function columnDefinitions(tabId: BackupsTabId): TableProps.ColumnDefinition<AutomatedBackup>[] {
  return [
    {
      id: 'database',
      header: 'DB instance or cluster',
      // A retained backup outlives its database, so only the Current Region tab links
      cell: (backup) =>
        tabId === 'current-region' ? (
          <RouterLink href={rdsPaths.database(backup.kind, backup.databaseId)}>
            {backup.databaseId}
          </RouterLink>
        ) : (
          backup.databaseId
        ),
      sortingField: 'databaseId',
      isRowHeader: true,
    },
    {
      id: 'earliest',
      header: 'Earliest restorable time',
      cell: (backup) => formatDateTime(backup.earliestRestorableTime),
      sortingField: 'earliestRestorableTime',
    },
    {
      id: 'latest',
      header: 'Latest restorable time',
      cell: (backup) => formatDateTime(backup.latestRestorableTime),
      sortingField: 'latestRestorableTime',
    },
    {
      id: 'engine',
      header: 'Engine',
      cell: (backup) => formatEngine(backup.engine),
      sortingField: 'engine',
    },
    {
      id: 'zone',
      header: 'Zone',
      cell: (backup) => formatValue(backup.availabilityZone),
      sortingField: 'availabilityZone',
    },
    {
      id: 'region',
      header: 'Source Region',
      cell: (backup) => formatValue(backup.region),
      sortingField: 'region',
    },
    {
      id: 'encrypted',
      header: 'Encrypted',
      cell: (backup) => formatYesNo(backup.encrypted),
      sortingField: 'encrypted',
    },
  ];
}

function backupActions(tabId: BackupsTabId, backup: AutomatedBackup | null) {
  if (tabId === 'current-region') {
    return [{ id: 'restore', text: 'Restore to point in time', disabled: !backup }];
  }
  const isCluster = backup?.kind === 'cluster';
  const item: ButtonDropdownProps.Item = {
    id: 'delete',
    text: 'Delete',
    disabled: !backup || isCluster,
    disabledReason: isCluster ? CLUSTER_DELETE_UNSUPPORTED : undefined,
  };
  return [item];
}

function DeleteBackupModal({
  backup,
  onDismiss,
}: {
  backup: AutomatedBackup;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteBackup = useDeleteInstanceAutomatedBackup();

  function confirm(): void {
    deleteBackup.mutate(backup.resourceId, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully deleted the automated backups of ${backup.databaseId}.`,
        });
        onDismiss();
      },
      onError: (error) =>
        reportError(error, `Failed to delete the automated backups of ${backup.databaseId}`),
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete automated backups?"
      confirmationText={DELETE_CONFIRMATION_TEXT}
      fieldLabel={DELETE_CONFIRMATION_LABEL}
      confirmLabel="Delete"
      loading={deleteBackup.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      The retained automated backups of <Box variant="strong">{backup.databaseId}</Box> will be
      permanently deleted. You can't restore the DB instance from them afterwards.
    </TypedConfirmationModal>
  );
}

function matchesBackup(backup: AutomatedBackup, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [backup.databaseId, backup.engine, formatEngine(backup.engine)].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

function BackupsTable({ tabId }: { tabId: BackupsTabId }) {
  const navigate = useNavigate();
  const settings = TABS[tabId];
  const { data, error, isPending, refetch } = useAutomatedBackups();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<AutomatedBackup | null>(null);
  const backups = (data ?? []).filter((backup) => backup.status === settings.status);

  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(backups, {
    filtering: {
      filteringFunction: matchesBackup,
      empty: (
        <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
          {settings.empty}
        </Box>
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description="No backups match the filter."
          action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: { sortingField: 'databaseId' } } },
    selection: { trackBy: backupKey },
  });

  const selectedKey = collectionProps.selectedItems?.[0];
  const selected = selectedKey
    ? (backups.find((backup) => backupKey(backup) === backupKey(selectedKey)) ?? null)
    : null;

  function runAction(actionId: string): void {
    if (!selected) return;
    if (actionId === 'restore')
      navigate(rdsPaths.restorePointInTime(selected.kind, selected.databaseId));
    if (actionId === 'delete' && selected.kind === 'instance') setDeleting(selected);
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="automated backups"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        selectionType="single"
        variant="container"
        loading={isPending}
        loadingText="Loading automated backups"
        columnDefinitions={columnDefinitions(tabId)}
        ariaLabels={{
          selectionGroupLabel: 'Items selection',
          itemSelectionLabel: (_selection, backup) => `Select ${backup.databaseId}`,
          tableLabel: settings.title,
        }}
        header={
          <Header
            counter={`(${backups.length})`}
            info={<InfoLink topic="Active backups" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel="Refresh" onClick={() => void refetch()} />
                <ButtonDropdown
                  disabled={!selected}
                  items={backupActions(tabId, selected)}
                  onItemClick={({ detail }) => runAction(detail.id)}
                >
                  Actions
                </ButtonDropdown>
              </SpaceBetween>
            }
          >
            {settings.title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={settings.filterLabel}
            filteringAriaLabel={settings.filterLabel}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="backups"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deleting && (
        <DeleteBackupModal
          backup={deleting}
          onDismiss={() => {
            setDeleting(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </SpaceBetween>
  );
}

/** Automated backups, as captured: Current Region and Retained (no Replicated, one Region). */
export function AutomatedBackupsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: BackupsTabId =
    searchParams.get(TAB_PARAM) === 'retained' ? 'retained' : 'current-region';

  return (
    <ContentLayout header={<Header variant="h1">Automated Backups</Header>}>
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) =>
          setSearchParams(detail.activeTabId === 'retained' ? { [TAB_PARAM]: 'retained' } : {}, {
            replace: true,
          })
        }
        tabs={[
          {
            id: 'current-region',
            label: 'Current Region',
            content: <BackupsTable tabId="current-region" />,
          },
          { id: 'retained', label: 'Retained', content: <BackupsTable tabId="retained" /> },
        ]}
      />
    </ContentLayout>
  );
}
