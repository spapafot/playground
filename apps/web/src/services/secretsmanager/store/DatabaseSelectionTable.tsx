import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatUtcDateTime } from '../secretsmanager-format';
import { useDatabases } from '../secretsmanager-queries';
import type { Database, DatabaseType } from '../secretsmanager-types';
import { matchCountText } from '../../../utils/match-count';

interface TableText {
  filterPlaceholder: string;
  identifierHeader: string;
  tableLabel: string;
  showsEngine: boolean;
}

// Captures 02 (RDS) and 11 (DocumentDB)
const TABLE_TEXT: Readonly<Record<DatabaseType, TableText>> = {
  rds: {
    filterPlaceholder: 'Search instances',
    identifierHeader: 'DB instance',
    tableLabel: 'RDS selection',
    showsEngine: true,
  },
  docdb: {
    filterPlaceholder: 'Search clusters',
    identifierHeader: 'DB cluster',
    tableLabel: 'DocumentDB selection',
    showsEngine: false,
  },
};

// ISO 8601 strings sort as text; a missing date sorts first
function compareDates(left: string | null, right: string | null): number {
  return (left ?? '').localeCompare(right ?? '');
}

// Built once, for the same reason as the list's: the table matches the sorting column by identity
function byCreatedDate(left: Database, right: Database): number {
  return compareDates(left.createdDate, right.createdDate);
}

function columnDefinitions(text: TableText): TableProps.ColumnDefinition<Database>[] {
  return [
    {
      id: 'identifier',
      header: text.identifierHeader,
      cell: (database) => database.identifier,
      sortingField: 'identifier',
      isRowHeader: true,
    },
    ...(text.showsEngine
      ? [
          {
            id: 'engine',
            header: 'DB engine',
            cell: (database: Database) => database.engine,
            sortingField: 'engine',
          },
        ]
      : []),
    {
      id: 'status',
      header: 'Status',
      cell: (database) => database.status,
      sortingField: 'status',
    },
    {
      id: 'createdDate',
      header: 'Creation date (UTC)',
      cell: (database) => formatUtcDateTime(database.createdDate),
      sortingComparator: byCreatedDate,
    },
  ];
}

function matchesDatabase(database: Database, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [database.identifier, database.engine, database.status].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

interface DatabaseSelectionTableProps {
  type: DatabaseType;
  selected: Database | null;
  /** Null clears the choice: choosing a database is optional in Playground. */
  onChange: (database: Database | null) => void;
}

/** The single-select "Database" table of step 1 for RDS instances or DocumentDB clusters. */
export function DatabaseSelectionTable({ type, selected, onChange }: DatabaseSelectionTableProps) {
  const text = TABLE_TEXT[type];
  const { data: databases, error, isPending, refetch } = useDatabases(type);
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    databases ?? [],
    {
      filtering: {
        filteringFunction: matchesDatabase,
        empty: (
          <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
            <Box variant="strong" color="inherit">
              No databases
            </Box>
          </Box>
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No databases match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: { sortingField: 'identifier' } } },
    },
  );
  // The row object of the latest fetch, so the selection survives a refetch
  const selectedItem = selected
    ? (databases?.find((database) => database.identifier === selected.identifier) ?? selected)
    : null;

  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="databases"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(text)}
        variant="embedded"
        selectionType="single"
        trackBy="identifier"
        selectedItems={selectedItem ? [selectedItem] : []}
        onSelectionChange={({ detail }) => {
          const [database] = detail.selectedItems;
          if (database) onChange(database);
        }}
        loading={isPending}
        loadingText="Loading databases"
        ariaLabels={{
          selectionGroupLabel: text.tableLabel,
          itemSelectionLabel: (_selection, database) => `Select ${database.identifier}`,
          tableLabel: text.tableLabel,
        }}
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={text.filterPlaceholder}
            filteringAriaLabel={text.filterPlaceholder}
            countText={matchCountText(filteredItemsCount)}
          />
        }
      />
      {/* A single-select table cannot deselect; the secret then stores the credentials only */}
      {selectedItem && <Button onClick={() => onChange(null)}>Clear selection</Button>}
    </SpaceBetween>
  );
}
