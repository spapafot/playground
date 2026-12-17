import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { formatDateTime, formatRegion } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { tableBucketPaths } from './table-buckets-paths';
import { useTableBuckets } from './table-buckets-queries';
import { DeleteTableBucketModal } from './TableBucketModals';

type OpenModal = { kind: 'delete'; name: string } | null;

export function TableBucketListPage() {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useTableBuckets();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => navigate(tableBucketPaths.create);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Table buckets store tabular data in the Apache Iceberg format and keep the tables compact."
        >
          Table buckets
        </Header>
      }
    >
      <S3ResourceTable
        title="Table buckets"
        resourceLabel="table buckets"
        query={query}
        itemKey={(bucket) => bucket.name}
        filterPlaceholder="Find table buckets by name"
        emptyDescription="You don't have any table buckets."
        emptyAction={<Button onClick={openCreate}>Create table bucket</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => void copyText('Table bucket ARN', selected?.arn ?? '')}
            >
              Copy ARN
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create table bucket
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => (
              <RouterLink href={tableBucketPaths.bucket(name)}>{name}</RouterLink>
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
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
        ]}
      />
      {openModal && (
        <DeleteTableBucketModal name={openModal.name} onDismiss={() => setOpenModal(null)} />
      )}
    </ContentLayout>
  );
}
