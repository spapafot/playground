import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { formatStoredBytes } from '../logs-format';
import type { LookupTableSummary } from './lookup-tables-api';
import { useLookupTables } from './lookup-tables-queries';

function matches(table: LookupTableSummary, filterText: string): boolean {
  const text = filterText.trim().toLowerCase();
  return !text || `${table.name}\n${table.description}`.toLowerCase().includes(text);
}

interface LookupTablesModalProps {
  onView: (name: string) => void;
  onCreate: () => void;
  onEdit: (name: string) => void;
  onDelete: (name: string) => void;
  /** Adds a lookup command for the table to the open query tab. */
  onAddToQuery: (table: LookupTableSummary) => void;
  onDismiss: () => void;
}

/**
 * "Lookup tables" (built without a capture): CSV tables that the `lookup` command of a query
 * joins on. The selection is held by name and read from the current list after each refetch.
 */
export function LookupTablesModal({
  onView,
  onCreate,
  onEdit,
  onDelete,
  onAddToQuery,
  onDismiss,
}: LookupTablesModalProps) {
  const { data: tables, error, isPending, refetch, isFetching } = useLookupTables();
  const [filterText, setFilterText] = useState('');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const items = (tables ?? []).filter((table) => matches(table, filterText));
  const selected = (tables ?? []).find((table) => table.name === selectedName);

  const columns: TableProps.ColumnDefinition<LookupTableSummary>[] = [
    {
      id: 'name',
      header: 'Table name',
      cell: (table) => <Link onFollow={() => onView(table.name)}>{table.name}</Link>,
      isRowHeader: true,
    },
    { id: 'description', header: 'Description', cell: (table) => table.description || EMPTY_VALUE },
    {
      id: 'fields',
      header: 'Columns',
      cell: (table) => table.fields.join(', ') || EMPTY_VALUE,
      maxWidth: 300,
    },
    { id: 'records', header: 'Records', cell: (table) => table.recordCount },
    { id: 'size', header: 'Size', cell: (table) => formatStoredBytes(table.sizeBytes) },
    {
      id: 'lastUpdated',
      header: 'Last updated',
      cell: (table) => formatDateTime(table.lastUpdatedTime),
    },
  ];

  return (
    <Modal
      visible
      size="max"
      header="Lookup tables"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Close
            </Button>
            <Button
              variant="primary"
              disabled={!selected}
              onClick={() => {
                if (!selected) return;
                onAddToQuery(selected);
                onDismiss();
              }}
            >
              Add to query
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="lookup tables"
          onRetry={() => void refetch()}
        />
      ) : (
        <Table
          items={items}
          trackBy="name"
          columnDefinitions={columns}
          selectionType="single"
          selectedItems={selected ? [selected] : []}
          onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
          loading={isPending}
          loadingText="Loading lookup tables"
          variant="embedded"
          contentDensity="compact"
          sortingDisabled
          header={
            <Header
              counter={tables ? `(${tables.length})` : undefined}
              description="Queries join a table with the lookup command, for example | lookup codes code OUTPUT label."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh lookup tables"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button disabled={!selected} onClick={() => selected && onDelete(selected.name)}>
                    Delete
                  </Button>
                  <Button disabled={!selected} onClick={() => selected && onEdit(selected.name)}>
                    Edit
                  </Button>
                  <Button onClick={onCreate}>Create lookup table</Button>
                </SpaceBetween>
              }
            >
              Tables
            </Header>
          }
          filter={
            <TextFilter
              filteringText={filterText}
              filteringPlaceholder="Find lookup tables"
              filteringAriaLabel="Find lookup tables"
              onChange={({ detail }) => setFilterText(detail.filteringText)}
            />
          }
          ariaLabels={{
            tableLabel: 'Lookup tables',
            selectionGroupLabel: 'Lookup tables',
            itemSelectionLabel: (_selection, table) => table.name,
          }}
          empty={
            filterText ? (
              <EmptyState title="No matches" description="No lookup table matches the filter." />
            ) : (
              <EmptyState
                title="No lookup tables"
                description="Create a lookup table from CSV data to enrich query results."
              />
            )
          }
        />
      )}
    </Modal>
  );
}
