import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { EMPTY_VALUE } from '../../../config';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { STATUS_COLUMN_WIDTH } from './file-system-text';
import { fileSystemPaths } from './file-systems-paths';
import { useFileSystemAccessPoints } from './file-systems-queries';
import type { PosixUser } from './file-systems-types';
import { DeleteFileSystemAccessPointModal } from './FileSystemModals';
import { FileSystemStatus } from './FileSystemStatus';

type OpenModal = { kind: 'delete'; id: string } | null;

/** "1000:1000 (1001, 1002)": user, group and the secondary groups. */
function formatPosixUser(user: PosixUser | null): string {
  if (!user) return EMPTY_VALUE;
  const secondaryGroups = user.secondaryGids?.length ? ` (${user.secondaryGids.join(', ')})` : '';
  return `${user.uid}:${user.gid}${secondaryGroups}`;
}

export function FileSystemAccessPointsTab({ fileSystemId }: { fileSystemId: string }) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useFileSystemAccessPoints(fileSystemId);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => navigate(fileSystemPaths.createAccessPoint(fileSystemId));

  return (
    <>
      <S3ResourceTable
        title="Access points"
        resourceLabel="access points"
        description="An access point mounts the file system at one directory and as one POSIX user. It can't be edited after it is created."
        query={query}
        itemKey={(accessPoint) => accessPoint.id}
        searchText={({ id, name }) => [id, name].join(' ')}
        filterPlaceholder="Find access points"
        emptyDescription="This file system doesn't have any access points."
        emptyAction={<Button onClick={openCreate}>Create access point</Button>}
        defaultSortingField="id"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => void copyText('Access point ARN', selected?.arn ?? '')}
            >
              Copy ARN
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', id: selected.id })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create access point
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'id',
            header: 'Access point ID',
            cell: ({ id }) => (
              <RouterLink href={fileSystemPaths.accessPoint(fileSystemId, id)}>{id}</RouterLink>
            ),
            sortingField: 'id',
            isRowHeader: true,
          },
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => name ?? EMPTY_VALUE,
            sortingField: 'name',
          },
          {
            id: 'status',
            header: 'Status',
            minWidth: STATUS_COLUMN_WIDTH,
            cell: ({ status }) => <FileSystemStatus status={status} />,
            sortingField: 'status',
          },
          {
            id: 'rootDirectory',
            header: 'Root directory path',
            cell: ({ rootDirectory }) => rootDirectory?.path ?? '/',
          },
          {
            id: 'posixUser',
            header: 'POSIX user',
            cell: ({ posixUser }) => formatPosixUser(posixUser),
          },
        ]}
      />
      {openModal && (
        <DeleteFileSystemAccessPointModal
          fileSystemId={fileSystemId}
          id={openModal.id}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
