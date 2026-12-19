import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { LoadingState } from '../../../../components/LoadingState';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../../components/RouterLink';
import { StarredTableName } from '../../components/FavoriteStar';
import { LastUpdated } from '../../components/LastUpdated';
import { TablePickerLayout } from '../../components/TablePickerLayout';
import { dynamodbPaths, readTableTab, type TableTabId } from '../../dynamodb-paths';
import { useTable } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import { DeleteTablesModal } from '../DeleteTablesModal';
import { ManageTagsModal } from '../ManageTagsModal';
import { MonitorTab } from '../monitor/MonitorTab';
import { PermissionsTab } from '../permissions/PermissionsTab';
import { ExportsAndStreamsTab } from '../streams/ExportsAndStreamsTab';
import { BackupsTab } from './BackupsTab';
import { CapacityContainer } from './CapacityContainer';
import { DeletionProtectionContainer } from './DeletionProtectionContainer';
import { EncryptionContainer } from './EncryptionContainer';
import { GeneralInformationContainer } from './GeneralInformationContainer';
import { IndexesTab } from './IndexesTab';
import { PitrAlert } from './PitrAlert';
import type { TableRefresh } from './table-refresh';
import { TableTagsContainer } from './TableTagsContainer';
import { TtlContainer } from './TtlContainer';
import { WarmThroughputContainer } from './WarmThroughputContainer';

type TableAction =
  | 'edit-capacity'
  | 'update-table-class'
  | 'create-index'
  | 'create-backup'
  | 'export-to-s3'
  | 'manage-tags'
  | 'delete-table';

/** Actions that open a page, by the path they open. */
const PAGE_ACTIONS: Partial<Record<TableAction, (tableName: string) => string>> = {
  'edit-capacity': dynamodbPaths.editCapacity,
  'update-table-class': dynamodbPaths.updateTableClass,
  'create-index': dynamodbPaths.createIndex,
  'create-backup': dynamodbPaths.createBackup,
  'export-to-s3': dynamodbPaths.exportTable,
};
type OpenModal = 'none' | 'manage-tags' | 'delete';

interface SettingsTabProps {
  table: TableDetail;
  refresh: TableRefresh;
}

function SettingsTab({ table, refresh }: SettingsTabProps) {
  return (
    <SpaceBetween size="l">
      <PitrAlert table={table} />
      <GeneralInformationContainer table={table} />
      <CapacityContainer table={table} />
      <WarmThroughputContainer table={table} />
      <DeletionProtectionContainer table={table} />
      <TtlContainer table={table} refresh={refresh} />
      <EncryptionContainer table={table} />
      <TableTagsContainer table={table} refresh={refresh} />
    </SpaceBetween>
  );
}

export function TableDetailPage() {
  const { name: tableName = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const activeTab = readTableTab(searchParams);
  const { data: table, error, isPending, isFetching, dataUpdatedAt, refetch } = useTable(tableName);
  const [openModal, setOpenModal] = useState<OpenModal>('none');

  const refresh: TableRefresh = {
    updatedAt: dataUpdatedAt,
    isRefreshing: isFetching && !isPending,
    onRefresh: () => void refetch(),
  };

  function runAction(action: TableAction): void {
    const pagePath = PAGE_ACTIONS[action];
    if (pagePath) {
      navigate(pagePath(tableName));
      return;
    }
    setOpenModal(action === 'manage-tags' ? 'manage-tags' : 'delete');
  }

  function selectTab(tabId: TableTabId): void {
    navigate(dynamodbPaths.table(tableName, tabId), { replace: true });
  }

  function renderContent() {
    if (error && isNotFound(error)) {
      return (
        <NotFoundState
          title="Table not found"
          message={`The table ${tableName} does not exist in this Region.`}
          backHref={dynamodbPaths.tables}
          backText="Go to Tables"
        />
      );
    }
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="table" onRetry={() => void refetch()} />
      );
    }
    if (isPending || !table) {
      return <LoadingState text="Loading table" />;
    }
    return (
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => selectTab(detail.activeTabId as TableTabId)}
        tabs={[
          {
            id: 'overview',
            label: 'Settings',
            // Keyed by table so per-table state, such as a live item count, starts over
            content: <SettingsTab key={table.name} table={table} refresh={refresh} />,
          },
          { id: 'indexes', label: 'Indexes', content: <IndexesTab table={table} /> },
          { id: 'monitor', label: 'Monitor', content: <MonitorTab table={table} /> },
          { id: 'backups', label: 'Backups', content: <BackupsTab table={table} /> },
          {
            id: 'exports',
            label: 'Exports and streams',
            content: <ExportsAndStreamsTab table={table} />,
          },
          { id: 'permissions', label: 'Permissions', content: <PermissionsTab table={table} /> },
        ]}
      />
    );
  }

  return (
    <TablePickerLayout
      selectedTableName={tableName}
      onSelectTable={(selectedName) => navigate(dynamodbPaths.table(selectedName))}
    >
      <SpaceBetween size="l">
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <LastUpdated {...refresh} refreshAriaLabel="Refresh table details" />
              <ButtonDropdown
                disabled={!table}
                items={[
                  { id: 'edit-capacity', text: 'Edit capacity' },
                  { id: 'update-table-class', text: 'Update table class' },
                  { id: 'create-index', text: 'Create index' },
                  { id: 'create-backup', text: 'Create backup' },
                  { id: 'export-to-s3', text: 'Export to S3' },
                  { id: 'manage-tags', text: 'Manage tags' },
                  { id: 'delete-table', text: 'Delete table' },
                ]}
                onItemClick={({ detail }) => runAction(detail.id as TableAction)}
              >
                Actions
              </ButtonDropdown>
              <Button
                variant="primary"
                href={dynamodbPaths.exploreTable(tableName)}
                onFollow={followLink}
              >
                Explore table items
              </Button>
            </SpaceBetween>
          }
        >
          <StarredTableName tableName={tableName}>{tableName}</StarredTableName>
        </Header>
        {renderContent()}
      </SpaceBetween>
      {openModal === 'manage-tags' && (
        <ManageTagsModal tableName={tableName} onDismiss={() => setOpenModal('none')} />
      )}
      {openModal === 'delete' && table && (
        <DeleteTablesModal
          tables={[table]}
          onDismiss={() => setOpenModal('none')}
          onDeleted={() => navigate(dynamodbPaths.tables)}
        />
      )}
    </TablePickerLayout>
  );
}
