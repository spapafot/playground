import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { PublicKey } from '../cloudfront-types';
import { DeletePublicKeyModal } from './DeleteKeyModals';
import { usePublicKeys } from './key-queries';
import { keyTypeOf } from './key-type';

interface PublicKeyRow extends PublicKey {
  type: string;
}

const COLUMNS: TableProps.ColumnDefinition<PublicKeyRow>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => <RouterLink href={cloudFrontPaths.publicKey(id)}>{id}</RouterLink>,
    sortingField: 'id',
    isRowHeader: true,
    minWidth: 180,
  },
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => orEmpty(name),
    sortingField: 'name',
    minWidth: 180,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => type,
    sortingField: 'type',
    minWidth: 130,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => orEmpty(description),
    sortingField: 'description',
    minWidth: 180,
  },
];

function toRow(key: PublicKey): PublicKeyRow {
  return { ...key, type: keyTypeOf(key.encodedKey) };
}

export function PublicKeysPage() {
  const navigate = useNavigate();
  const query = usePublicKeys();
  const [toDelete, setToDelete] = useState<PublicKey | null>(null);
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => navigate(cloudFrontPaths.createPublicKey)}>
      Create public key
    </Button>
  );

  return (
    <>
      <ResourceTable
        title="Public keys"
        info={<InfoLink topic="Public keys" />}
        query={{ ...query, data: query.data?.map(toRow) }}
        columnDefinitions={COLUMNS}
        isSelectable
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, type, description }) => [id, name, type, description]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setToDelete(selected)}>
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
        emptyTitle="No public keys"
        emptyDescription="You don't have any public keys."
        emptyAction={createButton('normal')}
      />
      {toDelete && <DeletePublicKeyModal resource={toDelete} onDismiss={() => setToDelete(null)} />}
    </>
  );
}
