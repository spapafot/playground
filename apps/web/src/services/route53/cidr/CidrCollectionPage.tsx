import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { route53Paths } from '../route53-paths';
import { useCidrCollections } from '../route53-queries';
import type { CidrCollection, CidrLocation } from '../route53-types';
import { CidrLocationModal, DeleteLocationModal } from './CidrLocationModals';
import { DeleteCollectionModal } from './DeleteCollectionModal';

const CREATE_LOCATION_LABEL = 'Create CIDR location';

const COLUMNS: TableProps.ColumnDefinition<CidrLocation>[] = [
  {
    id: 'name',
    header: 'CIDR location name',
    cell: ({ name }) => name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'blocks',
    header: 'CIDR blocks',
    cell: ({ cidrBlocks }) => cidrBlocks.map((block) => <div key={block}>{block}</div>),
  },
];

/** The dialog that is open, with the collection as it was when it opened. */
type OpenDialog = { collection: CidrCollection } & (
  | { kind: 'delete-collection' }
  | { kind: 'save'; location: CidrLocation | null }
  | { kind: 'delete'; location: CidrLocation }
);

function CollectionDialog({ dialog, onDismiss }: { dialog: OpenDialog; onDismiss: () => void }) {
  const navigate = useNavigate();
  switch (dialog.kind) {
    case 'delete-collection':
      return (
        <DeleteCollectionModal
          collection={dialog.collection}
          onDismiss={onDismiss}
          onDeleted={() => navigate(route53Paths.cidrCollections)}
        />
      );
    case 'save':
      return <CidrLocationModal {...dialog} onDismiss={onDismiss} />;
    case 'delete':
      return <DeleteLocationModal {...dialog} onDismiss={onDismiss} />;
  }
}

/** Built without a capture. */
export function CidrCollectionPage() {
  const { collectionId = '' } = useParams();
  // Route 53 has no call for one collection
  const query = useCidrCollections();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const collection = query.data?.find(({ id }) => id === collectionId);

  if (query.error && !query.data) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="CIDR collection"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (query.isPending) return <LoadingState text="Loading CIDR collection" />;
  if (!collection) {
    return (
      <NotFoundState
        title="CIDR collection not found"
        message={`The CIDR collection ${collectionId} does not exist.`}
        backHref={route53Paths.cidrCollections}
        backText="Go to CIDR collections"
      />
    );
  }

  const createLocation = () => setDialog({ kind: 'save', collection, location: null });
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="CIDR collection details" />}
          actions={
            <Button onClick={() => setDialog({ kind: 'delete-collection', collection })}>
              Delete
            </Button>
          }
        >
          {collection.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Collection details</Header>}>
          <KeyValuePairs
            columns={2}
            items={[
              {
                label: 'Collection ID',
                value: <CopyableValue label="Collection ID" value={collection.id} />,
              },
              { label: 'ARN', value: <CopyableValue label="ARN" value={collection.arn} /> },
            ]}
          />
        </Container>
        <ResourceTable
          title="CIDR locations"
          resourceLabel="CIDR locations"
          variant="container"
          query={{ ...query, data: collection.locations }}
          columnDefinitions={COLUMNS}
          getKey={({ name }) => name}
          getName={({ name }) => name}
          getSearchTexts={({ name, cidrBlocks }) => [name, ...cidrBlocks]}
          emptyTitle="No CIDR locations"
          emptyDescription="Only the default location of the collection can be used in a record."
          emptyAction={<Button onClick={createLocation}>{CREATE_LOCATION_LABEL}</Button>}
          isSelectable
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected}
                onClick={() =>
                  selected && setDialog({ kind: 'delete', collection, location: selected })
                }
              >
                Delete
              </Button>
              <Button
                disabled={!selected}
                onClick={() =>
                  selected && setDialog({ kind: 'save', collection, location: selected })
                }
              >
                Edit
              </Button>
              <Button variant="primary" onClick={createLocation}>
                {CREATE_LOCATION_LABEL}
              </Button>
            </SpaceBetween>
          )}
        />
      </SpaceBetween>
      {dialog && <CollectionDialog dialog={dialog} onDismiss={() => setDialog(null)} />}
    </ContentLayout>
  );
}
