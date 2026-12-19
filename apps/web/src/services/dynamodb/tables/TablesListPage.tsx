import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { LastUpdated } from '../components/LastUpdated';
import {
  matchesTableName,
  matchesTagFilter,
  NO_TAG_FILTER,
  type TagFilter,
} from '../components/table-filters';
import { TagKeySelect, TagValueSelect } from '../components/TagFilterSelects';
import { dynamodbPaths } from '../dynamodb-paths';
import { useTables } from '../dynamodb-queries';
import type { TableSummary } from '../dynamodb-types';
import { DeleteTablesModal } from './DeleteTablesModal';
import { ManageTagsModal } from './ManageTagsModal';
import { TABLE_COLUMN_DEFINITIONS } from './tables-list-columns';
import { DEFAULT_TABLES_LIST_PREFERENCES, TablesListPreferences } from './TablesListPreferences';

const RESOURCE_LABEL = 'tables';
const FILTER_GRID = [
  { colspan: { default: 12, s: 4 } },
  { colspan: { default: 12, s: 4 } },
  { colspan: { default: 12, s: 4 } },
];

type TableAction = 'explore' | 'edit-capacity' | 'manage-tags';

type OpenModal =
  | { kind: 'none' }
  | { kind: 'delete'; tables: TableSummary[] }
  | { kind: 'manage-tags'; tableName: string };

function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

export function TablesListPage() {
  const navigate = useNavigate();
  const { data: tables, error, isPending, isFetching, dataUpdatedAt, refetch } = useTables();
  const [tagFilter, setTagFilter] = useState<TagFilter>(NO_TAG_FILTER);
  const [preferences, setPreferences] = useState(DEFAULT_TABLES_LIST_PREFERENCES);
  const [openModal, setOpenModal] = useState<OpenModal>({ kind: 'none' });
  const allTables = tables ?? [];
  const tablesMatchingTag = allTables.filter((table) => matchesTagFilter(table, tagFilter));

  const { items, actions, collectionProps, filterProps, paginationProps } = useCollection(
    tablesMatchingTag,
    {
      filtering: {
        filteringFunction: matchesTableName,
        empty: (
          <EmptyState
            title="No tables"
            description="You don't have any tables in this Region."
            action={
              <Button onClick={() => navigate(dynamodbPaths.createTable)}>Create table</Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No tables match the filter."
            action={
              <Button
                onClick={() => {
                  actions.setFiltering('');
                  setTagFilter(NO_TAG_FILTER);
                }}
              >
                Clear filter
              </Button>
            }
          />
        ),
      },
      pagination: { pageSize: preferences.pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    },
  );

  const selectedTables = collectionProps.selectedItems ?? [];
  const singleSelectedName = selectedTables.length === 1 ? (selectedTables[0]?.name ?? '') : '';

  function runAction(action: TableAction): void {
    if (!singleSelectedName) {
      return;
    }
    if (action === 'explore') {
      navigate(dynamodbPaths.exploreTable(singleSelectedName));
      return;
    }
    if (action === 'edit-capacity') {
      navigate(dynamodbPaths.editCapacity(singleSelectedName));
      return;
    }
    setOpenModal({ kind: 'manage-tags', tableName: singleSelectedName });
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        variant="full-page"
        stickyHeader
        items={items}
        columnDefinitions={TABLE_COLUMN_DEFINITIONS}
        columnDisplay={preferences.contentDisplay}
        wrapLines={preferences.wrapLines}
        selectionType="multi"
        trackBy="name"
        loading={isPending}
        loadingText="Loading tables"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Table selection',
          allItemsSelectionLabel: ({ selectedItems }) => `${selectedItems.length} items selected`,
          itemSelectionLabel: (_selection, table) => `Select ${table.name}`,
          tableLabel: 'Tables',
        }}
        header={
          <Header
            variant="h1"
            counter={formatCounter(allTables.length, selectedTables.length)}
            info={<InfoLink topic="Tables" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <LastUpdated
                  updatedAt={dataUpdatedAt}
                  isRefreshing={isFetching && !isPending}
                  refreshAriaLabel="Refresh"
                  onRefresh={() => void refetch()}
                />
                <ButtonDropdown
                  disabled={selectedTables.length === 0}
                  items={[
                    { id: 'explore', text: 'Explore items', disabled: !singleSelectedName },
                    { id: 'edit-capacity', text: 'Edit capacity', disabled: !singleSelectedName },
                    { id: 'manage-tags', text: 'Manage tags', disabled: !singleSelectedName },
                  ]}
                  onItemClick={({ detail }) => runAction(detail.id as TableAction)}
                >
                  Actions
                </ButtonDropdown>
                <Button
                  disabled={selectedTables.length === 0}
                  onClick={() => setOpenModal({ kind: 'delete', tables: [...selectedTables] })}
                >
                  Delete
                </Button>
                <ButtonDropdown
                  variant="primary"
                  ariaLabel="More create options"
                  mainAction={{
                    text: 'Create table',
                    onClick: () => navigate(dynamodbPaths.createTable),
                  }}
                  items={[{ id: 'import', text: 'Import from S3' }]}
                  onItemClick={({ detail }) => {
                    if (detail.id === 'import') {
                      navigate(dynamodbPaths.importTable);
                    }
                  }}
                />
              </SpaceBetween>
            }
          >
            Tables
          </Header>
        }
        filter={
          <Grid gridDefinition={FILTER_GRID}>
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find tables"
              filteringAriaLabel="Find tables"
            />
            <TagKeySelect tables={allTables} filter={tagFilter} onChange={setTagFilter} />
            <TagValueSelect tables={allTables} filter={tagFilter} onChange={setTagFilter} />
          </Grid>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={<TablesListPreferences preferences={preferences} onChange={setPreferences} />}
      />
      {openModal.kind === 'delete' && (
        <DeleteTablesModal
          tables={openModal.tables}
          onDismiss={() => setOpenModal({ kind: 'none' })}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
      {openModal.kind === 'manage-tags' && (
        <ManageTagsModal
          tableName={openModal.tableName}
          onDismiss={() => setOpenModal({ kind: 'none' })}
        />
      )}
    </SpaceBetween>
  );
}
