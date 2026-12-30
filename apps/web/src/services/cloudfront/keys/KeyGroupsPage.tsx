import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { KeyGroup } from '../cloudfront-types';
import { DeleteKeyGroupModal } from './DeleteKeyModals';
import { useKeyGroups } from './key-queries';

const COLUMNS: TableProps.ColumnDefinition<KeyGroup>[] = [
  {
    id: 'id',
    header: 'ID',
    cell: ({ id }) => <RouterLink href={cloudFrontPaths.keyGroup(id)}>{id}</RouterLink>,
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
    id: 'description',
    header: 'Description',
    cell: ({ description }) => orEmpty(description),
    sortingField: 'description',
    minWidth: 180,
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: ({ lastModifiedAt }) => formatDateTime(lastModifiedAt),
    sortingField: 'lastModifiedAt',
    minWidth: 160,
  },
];

export function KeyGroupsPage() {
  const navigate = useNavigate();
  const query = useKeyGroups();
  const [toDelete, setToDelete] = useState<KeyGroup | null>(null);
  const createButton = (variant: 'primary' | 'normal') => (
    <Button variant={variant} onClick={() => navigate(cloudFrontPaths.createKeyGroup)}>
      Create key group
    </Button>
  );

  return (
    <>
      <ResourceTable
        title="Key groups"
        query={query}
        columnDefinitions={COLUMNS}
        isSelectable
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(cloudFrontPaths.editKeyGroup(selected.id))}
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => selected && setToDelete(selected)}>
              Delete
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
        emptyTitle="No key groups"
        emptyDescription="You don't have any key groups."
        emptyAction={createButton('normal')}
      />
      {toDelete && <DeleteKeyGroupModal resource={toDelete} onDismiss={() => setToDelete(null)} />}
    </>
  );
}
