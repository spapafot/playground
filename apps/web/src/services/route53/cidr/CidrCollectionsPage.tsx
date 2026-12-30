import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { route53Paths } from '../route53-paths';
import { useCidrCollections } from '../route53-queries';
import type { CidrCollection } from '../route53-types';
import { DeleteCollectionModal } from './DeleteCollectionModal';

const CREATE_LABEL = 'Create CIDR collection';

function countBlocks({ locations }: CidrCollection): number {
  return locations.reduce((count, { cidrBlocks }) => count + cidrBlocks.length, 0);
}

const COLUMNS: TableProps.ColumnDefinition<CidrCollection>[] = [
  {
    id: 'name',
    header: 'Collection name',
    cell: ({ id, name }) => <RouterLink href={route53Paths.cidrCollection(id)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'id', header: 'Collection ID', cell: ({ id }) => id, sortingField: 'id' },
  {
    id: 'locations',
    header: 'CIDR locations',
    cell: ({ locations }) => locations.length,
    sortingComparator: (first, second) => first.locations.length - second.locations.length,
  },
  {
    id: 'blocks',
    header: 'CIDR blocks',
    cell: countBlocks,
    sortingComparator: (first, second) => countBlocks(first) - countBlocks(second),
  },
];

/** Built without a capture. */
export function CidrCollectionsPage() {
  const navigate = useNavigate();
  const query = useCidrCollections();
  // The refreshed list drops the deleted collection before the dialog closes
  const [deleted, setDeleted] = useState<CidrCollection | null>(null);
  const create = () => navigate(route53Paths.createCidrCollection);
  return (
    <>
      <ResourceTable
        title="CIDR collections"
        resourceLabel="CIDR collections"
        query={query}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, locations }) => [
          id,
          name,
          ...locations.flatMap((location) => [location.name, ...location.cidrBlocks]),
        ]}
        emptyTitle="No CIDR collections"
        emptyDescription="Records with the IP-based routing policy answer by the CIDR blocks of a collection."
        emptyAction={<Button onClick={create}>{CREATE_LABEL}</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeleted(selected)}>
              Delete
            </Button>
            <Button variant="primary" onClick={create}>
              {CREATE_LABEL}
            </Button>
          </SpaceBetween>
        )}
      />
      {deleted && <DeleteCollectionModal collection={deleted} onDismiss={() => setDeleted(null)} />}
    </>
  );
}
