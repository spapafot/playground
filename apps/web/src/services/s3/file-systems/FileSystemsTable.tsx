import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import { VersioningNotice } from '../components/VersioningNotice';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { STATUS_COLUMN_WIDTH } from './file-system-text';
import { fileSystemPaths } from './file-systems-paths';
import { useFileSystems } from './file-systems-queries';
import type { FileSystemSummary } from './file-systems-types';
import { DeleteFileSystemModal } from './FileSystemModals';
import { FileSystemStatus } from './FileSystemStatus';

interface FileSystemsTableProps {
  /** Shows the file systems of this bucket only, for the bucket page's tab. */
  bucketName?: string;
}

type OpenModal = { kind: 'delete'; id: string } | null;

export function FileSystemsTable({ bucketName }: FileSystemsTableProps) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useFileSystems(bucketName);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () =>
    navigate(bucketName ? fileSystemPaths.createForBucket(bucketName) : fileSystemPaths.create);

  return (
    <>
      <SpaceBetween size="m">
        {bucketName && (
          <VersioningNotice
            bucketName={bucketName}
            requirement="A file system needs a bucket with Bucket Versioning enabled."
          />
        )}
        <S3ResourceTable
          title="File systems"
          resourceLabel="file systems"
          description="A file system lets compute resources in a VPC read and write the objects of a bucket as files."
          query={query}
          itemKey={(fileSystem) => fileSystem.id}
          searchText={({ id, name, bucketName: bucket }) => [id, name, bucket].join(' ')}
          filterPlaceholder="Find file systems"
          emptyDescription={
            bucketName
              ? "This bucket doesn't have any file systems."
              : "You don't have any file systems in this Region."
          }
          emptyAction={
            <Button formAction="none" onClick={openCreate}>
              Create file system
            </Button>
          }
          defaultSortingField="creationDate"
          isSortedDescending
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="copy"
                disabled={!selected}
                onClick={() => void copyText('File system ARN', selected?.arn ?? '')}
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
                Create file system
              </Button>
            </SpaceBetween>
          )}
          columnDefinitions={[
            {
              id: 'id',
              header: 'File system ID',
              cell: ({ id }) => <RouterLink href={fileSystemPaths.detail(id)}>{id}</RouterLink>,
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
            ...(bucketName
              ? []
              : [
                  {
                    id: 'bucket',
                    header: 'Bucket',
                    cell: ({ bucketName: bucket }: FileSystemSummary) => (
                      <RouterLink href={s3Paths.bucket(bucket)}>{bucket}</RouterLink>
                    ),
                    sortingField: 'bucketName',
                  },
                ]),
            {
              id: 'creationDate',
              header: 'Creation date',
              cell: ({ creationDate }) => formatDateTime(creationDate),
              sortingField: 'creationDate',
            },
          ]}
        />
      </SpaceBetween>
      {openModal && (
        <DeleteFileSystemModal id={openModal.id} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}
