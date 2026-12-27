import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../../components/InfoLink';
import { ResourceTable } from '../../../../../components/ResourceTable';
import { RouterLink } from '../../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { StatusCell } from '../../../components/StatusCell';
import { buildAssessPaths } from '../../build-assess-paths';
import { DeleteLibraryModal } from './DeleteLibraryModal';
import { libraryStatus } from './library-format';
import { useLibraries } from './library-queries';
import type { LibrarySummary } from './library-types';

const COLUMNS: TableProps.ColumnDefinition<LibrarySummary>[] = [
  {
    id: 'name',
    header: 'Library name',
    cell: (library) => (
      <RouterLink href={buildAssessPaths.library(library.arn)}>{library.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: (library) => library.description ?? EMPTY_VALUE,
  },
  { id: 'id', header: 'Library ID', cell: (library) => library.id },
  {
    id: 'status',
    header: 'Status',
    cell: (library) => <StatusCell status={libraryStatus(library.status)} />,
    sortingField: 'status',
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: (library) => formatDateTime(library.createdAt),
    sortingField: 'createdAt',
  },
];

/** "Manage libraries", built without a capture. */
export function LibrariesPage() {
  const navigate = useNavigate();
  const query = useLibraries();
  const [deleting, setDeleting] = useState<LibrarySummary | null>(null);

  function create(): void {
    navigate(buildAssessPaths.createLibrary);
  }

  return (
    <>
      <ResourceTable
        title="Libraries"
        info={<InfoLink topic="Libraries" />}
        description="Enhance recognition accuracy by adding custom entities to your libraries. Train the system to improve audio transcription with specialized vocabulary."
        query={query}
        columnDefinitions={COLUMNS}
        getKey={(library) => library.arn}
        getName={(library) => library.name}
        getSearchTexts={(library) => [library.name, library.id, library.description ?? '']}
        emptyTitle="No libraries"
        emptyDescription="No libraries to display."
        emptyAction={<Button onClick={create}>Create library</Button>}
        isSelectable
        defaultSorting={{ columnId: 'createdAt', isDescending: true }}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
              Delete library
            </Button>
            <Button variant="primary" onClick={create}>
              Create library
            </Button>
          </SpaceBetween>
        )}
      />
      {deleting && <DeleteLibraryModal library={deleting} onDismiss={() => setDeleting(null)} />}
    </>
  );
}
