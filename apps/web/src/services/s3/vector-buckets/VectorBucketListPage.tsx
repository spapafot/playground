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
import { vectorBucketPaths } from './vector-buckets-paths';
import { useVectorBuckets } from './vector-buckets-queries';
import { DeleteVectorBucketModal } from './VectorBucketModals';

type OpenModal = { kind: 'delete'; name: string } | null;

export function VectorBucketListPage() {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useVectorBuckets();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => navigate(vectorBucketPaths.create);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="Vector buckets store vectors in indexes and find the ones most similar to a query."
        >
          Vector buckets
        </Header>
      }
    >
      <S3ResourceTable
        title="Vector buckets"
        resourceLabel="vector buckets"
        query={query}
        itemKey={(bucket) => bucket.name}
        filterPlaceholder="Find vector buckets by name"
        emptyDescription="You don't have any vector buckets."
        emptyAction={<Button onClick={openCreate}>Create vector bucket</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => void copyText('Vector bucket ARN', selected?.arn ?? '')}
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
              Create vector bucket
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => (
              <RouterLink href={vectorBucketPaths.bucket(name)}>{name}</RouterLink>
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
        <DeleteVectorBucketModal name={openModal.name} onDismiss={() => setOpenModal(null)} />
      )}
    </ContentLayout>
  );
}
