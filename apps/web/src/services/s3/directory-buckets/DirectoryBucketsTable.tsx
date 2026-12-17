import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { formatDateTime, formatRegion } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { directoryBucketPaths } from './directory-buckets-paths';
import { useDirectoryBuckets } from './directory-buckets-queries';
import { DeleteDirectoryBucketModal, EmptyDirectoryBucketModal } from './DirectoryBucketModals';

type OpenModal = { kind: 'empty' | 'delete'; name: string } | null;

/** The "Directory buckets" tab of the bucket list. */
export function DirectoryBucketsTable() {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useDirectoryBuckets();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => navigate(directoryBucketPaths.create);

  return (
    <>
      <S3ResourceTable
        title="Directory buckets"
        resourceLabel="directory buckets"
        infoTopic="Directory buckets"
        description="Directory buckets use the S3 Express One Zone storage class, which stores objects in a single Availability Zone."
        query={query}
        itemKey={(bucket) => bucket.name}
        filterPlaceholder="Find directory buckets by name"
        emptyDescription="You don't have any directory buckets."
        emptyAction={<Button onClick={openCreate}>Create bucket</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => selected && void copyText('Bucket ARN', selected.arn)}
            >
              Copy ARN
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'empty', name: selected.name })}
            >
              Empty
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create bucket
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => (
              <RouterLink href={directoryBucketPaths.detail(name)}>{name}</RouterLink>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'region',
            header: 'AWS Region',
            cell: ({ region }) => formatRegion(region),
            sortingField: 'region',
          },
          {
            id: 'availabilityZoneId',
            header: 'Availability Zone',
            cell: ({ availabilityZoneId }) => availabilityZoneId,
            sortingField: 'availabilityZoneId',
          },
          {
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
        ]}
      />
      {openModal?.kind === 'empty' && (
        <EmptyDirectoryBucketModal name={openModal.name} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteDirectoryBucketModal name={openModal.name} onDismiss={() => setOpenModal(null)} />
      )}
    </>
  );
}
