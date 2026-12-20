import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { ResourceTable, type ResourceQuery } from '../../../../components/ResourceTable';
import { formatDateTime } from '../../../../utils/format';
import type { MetricQuerySummary } from './metric-queries-types';

interface SavedQueriesTableProps {
  query: ResourceQuery<MetricQuerySummary>;
  openedId: string | null;
  onOpen: (saved: MetricQuerySummary) => void;
  onRename: (saved: MetricQuerySummary) => void;
  onDelete: (saved: MetricQuerySummary) => void;
}

/** Query Studio's saved Metrics Insights queries, with their folders in the name. */
export function SavedQueriesTable({
  query,
  openedId,
  onOpen,
  onRename,
  onDelete,
}: SavedQueriesTableProps) {
  const columnDefinitions: TableProps.ColumnDefinition<MetricQuerySummary>[] = [
    {
      id: 'path',
      header: 'Name',
      cell: (saved) => (
        <Link
          ariaLabel={`Open ${saved.path}`}
          onFollow={(event) => {
            event.preventDefault();
            onOpen(saved);
          }}
        >
          {saved.id === openedId ? <b>{saved.path}</b> : saved.path}
        </Link>
      ),
      sortingField: 'path',
      isRowHeader: true,
    },
    {
      id: 'updatedAt',
      header: 'Last updated',
      cell: (saved) => formatDateTime(saved.updatedAt),
      sortingField: 'updatedAt',
    },
  ];

  return (
    <ResourceTable<MetricQuerySummary>
      title="Saved queries"
      variant="container"
      query={query}
      columnDefinitions={columnDefinitions}
      getKey={(saved) => saved.id}
      getName={(saved) => saved.path}
      getSearchTexts={(saved) => [saved.path]}
      emptyTitle="No saved queries"
      emptyDescription="Save a query to run it again later."
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <Button disabled={!selected} onClick={() => selected && onDelete(selected)}>
            Delete
          </Button>
          <Button disabled={!selected} onClick={() => selected && onRename(selected)}>
            Rename
          </Button>
        </SpaceBetween>
      )}
    />
  );
}
