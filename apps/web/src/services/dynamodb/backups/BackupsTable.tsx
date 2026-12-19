import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatSize } from '../dynamodb-format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { Backup, BackupType } from '../dynamodb-types';
import { useBackups, useDeleteBackup } from './backups-queries';

const BACKUP_TYPE_LABELS: Record<BackupType, string> = {
  USER: 'On-demand',
  SYSTEM: 'System',
  AWS_BACKUP: 'AWS Backup',
};

export function BackupStatus({ status }: { status: string }) {
  if (status === 'AVAILABLE') {
    return <StatusIndicator type="success">Available</StatusIndicator>;
  }
  if (status === 'CREATING') {
    return <StatusIndicator type="in-progress">Creating</StatusIndicator>;
  }
  return (
    <StatusIndicator type="stopped">{status === 'DELETED' ? 'Deleted' : status}</StatusIndicator>
  );
}

function columnDefinitions(showTable: boolean): TableProps.ColumnDefinition<Backup>[] {
  return [
    {
      id: 'name',
      header: 'Backup name',
      cell: (backup) => backup.name,
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (backup) => <BackupStatus status={backup.status} />,
      sortingField: 'status',
    },
    ...(showTable
      ? [
          {
            id: 'table',
            header: 'Source table',
            cell: (backup: Backup) => (
              <RouterLink href={dynamodbPaths.table(backup.tableName)}>
                {backup.tableName}
              </RouterLink>
            ),
            sortingField: 'tableName',
          },
        ]
      : []),
    {
      id: 'type',
      header: 'Backup type',
      cell: (backup) => BACKUP_TYPE_LABELS[backup.type] ?? backup.type,
    },
    {
      id: 'size',
      header: 'Size',
      cell: (backup) => (backup.sizeBytes === null ? EMPTY_VALUE : formatSize(backup.sizeBytes)),
      sortingField: 'sizeBytes',
    },
    {
      id: 'created',
      header: 'Creation time',
      cell: (backup) => formatDateTime(backup.createdAt),
      sortingField: 'createdAt',
    },
    {
      id: 'expires',
      header: 'Expiration time',
      cell: (backup) => formatDateTime(backup.expiresAt),
    },
  ];
}

interface BackupsTableProps {
  /** Only this table's backups, on the table's Backups tab. */
  tableName?: string;
  variant: 'full-page' | 'container';
}

/** Built without a capture: on-demand backups with Restore, Delete and Create backup. */
export function BackupsTable({ tableName, variant }: BackupsTableProps) {
  const navigate = useNavigate();
  const query = useBackups(tableName);
  const deletion = useDeleteBackup();
  // Kept apart from the selection, which is gone as soon as the list no longer has the backup
  const [backupToDelete, setBackupToDelete] = useState<Backup | null>(null);
  const openCreate = () => navigate(dynamodbPaths.createBackup(tableName));

  return (
    <>
      <ResourceTable
        title="Backups"
        variant={variant}
        query={query}
        columnDefinitions={columnDefinitions(tableName === undefined)}
        getKey={(backup) => backup.arn}
        getName={(backup) => backup.name}
        getSearchTexts={(backup) => [backup.name, backup.tableName]}
        info={<InfoLink topic="Backups" />}
        description="An on-demand backup keeps a full copy of a table until you delete it. Restore it to a new table."
        emptyTitle="No backups"
        emptyDescription={
          tableName ? 'This table has no on-demand backups.' : 'You have no on-demand backups.'
        }
        emptyAction={<Button onClick={openCreate}>Create backup</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || selected.status !== 'AVAILABLE'}
              onClick={() => selected && setBackupToDelete(selected)}
            >
              Delete
            </Button>
            <Button
              disabled={!selected || selected.status !== 'AVAILABLE'}
              onClick={() => selected && navigate(dynamodbPaths.restoreBackup(selected.arn))}
            >
              Restore
            </Button>
            <Button variant={variant === 'full-page' ? 'primary' : 'normal'} onClick={openCreate}>
              Create backup
            </Button>
          </SpaceBetween>
        )}
      />
      {backupToDelete && (
        <DeleteResourceModal
          resourceType="backup"
          name={backupToDelete.name}
          deletion={deletion}
          variables={backupToDelete.arn}
          onDismiss={() => setBackupToDelete(null)}
        >
          Tables restored from it are kept.
        </DeleteResourceModal>
      )}
    </>
  );
}
