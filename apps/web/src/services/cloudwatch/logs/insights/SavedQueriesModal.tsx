import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import type { SavedQuery } from './saved-queries-api';
import { useSavedQueries } from './saved-queries-queries';
import { splitSavedQueryName } from './saved-query-name';

const COLUMNS: TableProps.ColumnDefinition<SavedQuery>[] = [
  {
    id: 'name',
    header: 'Query name',
    cell: (query) => splitSavedQueryName(query.name).name,
    isRowHeader: true,
  },
  {
    id: 'folder',
    header: 'Folder',
    cell: (query) => splitSavedQueryName(query.name).folder || EMPTY_VALUE,
  },
  {
    id: 'query',
    header: 'Query',
    cell: (query) => (
      <span className="lc-logs-event-text lc-logs-event-message">{query.queryString}</span>
    ),
    maxWidth: 400,
  },
  {
    id: 'logGroups',
    header: 'Log groups',
    cell: (query) => query.logGroupNames.join(', ') || EMPTY_VALUE,
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (query) => formatDateTime(query.lastModified),
  },
];

function matches(query: SavedQuery, filterText: string): boolean {
  const text = filterText.trim().toLowerCase();
  return !text || `${query.name}\n${query.queryString}`.toLowerCase().includes(text);
}

interface SavedQueriesModalProps {
  onDismiss: () => void;
  onOpen: (query: SavedQuery) => void;
  onDelete: (query: SavedQuery) => void;
}

/** "Saved queries" (built without a capture): open a saved query in the tab, or delete it. */
export function SavedQueriesModal({ onDismiss, onOpen, onDelete }: SavedQueriesModalProps) {
  const { data: savedQueries, error, isPending, refetch } = useSavedQueries();
  const [filterText, setFilterText] = useState('');
  const [selectedQueries, setSelectedQueries] = useState<SavedQuery[]>([]);
  const selectedQuery = selectedQueries[0];
  const items = (savedQueries ?? []).filter((query) => matches(query, filterText));

  return (
    <Modal
      visible
      size="max"
      header="Saved queries"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              disabled={!selectedQuery}
              onClick={() => selectedQuery && onDelete(selectedQuery)}
            >
              Delete
            </Button>
            <Button
              variant="primary"
              disabled={!selectedQuery}
              onClick={() => {
                if (!selectedQuery) return;
                onOpen(selectedQuery);
                onDismiss();
              }}
            >
              Open in editor
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="saved queries"
          onRetry={() => void refetch()}
        />
      ) : (
        <Table
          items={items}
          trackBy="id"
          columnDefinitions={COLUMNS}
          selectionType="single"
          selectedItems={selectedQueries}
          onSelectionChange={({ detail }) => setSelectedQueries(detail.selectedItems)}
          loading={isPending}
          loadingText="Loading saved queries"
          variant="embedded"
          contentDensity="compact"
          sortingDisabled
          filter={
            <TextFilter
              filteringText={filterText}
              filteringPlaceholder="Find saved queries"
              filteringAriaLabel="Find saved queries"
              onChange={({ detail }) => setFilterText(detail.filteringText)}
            />
          }
          ariaLabels={{
            tableLabel: 'Saved queries',
            selectionGroupLabel: 'Saved queries',
            itemSelectionLabel: (_selection, query) => query.name,
          }}
          empty={
            filterText ? (
              <EmptyState title="No matches" description="No saved query matches the filter." />
            ) : (
              <EmptyState
                title="No saved queries"
                description="Save a query from the editor to run it again later."
              />
            )
          }
        />
      )}
    </Modal>
  );
}
