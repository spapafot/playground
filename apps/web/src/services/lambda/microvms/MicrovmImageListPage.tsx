import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { ResourceListPage } from '../components/ResourceListPage';
import { formatRelativeTime } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import { useDeleteMicrovmImage, useMicrovmImages, type MicrovmImageSummary } from './microvms-api';
import { MicrovmState } from './MicrovmState';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<MicrovmImageSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => <RouterLink href={lambdaPaths.microvmImage(item.name)}>{item.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (item) => <MicrovmState state={item.state} />,
    sortingField: 'state',
  },
  {
    id: 'latestActiveVersion',
    header: 'Latest active version',
    cell: (item) => item.latestActiveVersion ?? EMPTY_VALUE,
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: (item) => formatRelativeTime(item.createdAt),
    sortingField: 'createdAt',
  },
];

/** Side navigation > MicroVMs > MicroVM Images. */
export function MicrovmImageListPage() {
  const navigate = useNavigate();
  const query = useMicrovmImages();
  const deleteImage = useDeleteMicrovmImage();
  const [deleting, setDeleting] = useState<MicrovmImageSummary | null>(null);
  return (
    <>
      <ResourceListPage
        title="MicroVM images"
        description="An image holds your code and a snapshot of it running. Each update builds a new version."
        resourceLabel="MicroVM images"
        query={query}
        columns={COLUMN_DEFINITIONS}
        rowId={(item) => item.name}
        searchText={(item) => `${item.name} ${item.state}`}
        defaultSortingField="name"
        createLabel="Create image"
        createHref={lambdaPaths.createMicrovmImage}
        rowActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
              Delete
            </Button>
            <Button
              disabled={!selected?.latestActiveVersion}
              onClick={() => selected && navigate(lambdaPaths.runMicrovm(selected.name))}
            >
              Run MicroVM
            </Button>
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="MicroVM image"
          name={deleting.name}
          resourceKey={deleting.name}
          mutation={deleteImage}
          onDismiss={() => setDeleting(null)}
        >
          Permanently delete the MicroVM image <b>{deleting.name}</b> with all its versions? Its
          MicroVMs must be terminated first. You can&apos;t undo this action.
        </DeleteResourceModal>
      )}
    </>
  );
}
