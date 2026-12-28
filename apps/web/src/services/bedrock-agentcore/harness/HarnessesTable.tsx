import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { matchCountText } from '../../../utils/match-count';
import { currentSelection } from '../components/current-selection';
import { RuntimeStatus } from '../runtime/components/RuntimeStatus';
import { isTransitional } from '../runtime/runtime-format';
import { harnessPaths } from './harness-paths';
import type { HarnessSummary } from './harness-types';

const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

interface HarnessesTableProps {
  harnesses: HarnessSummary[];
  isFetching: boolean;
  onRefresh: () => void;
  onDelete: (harness: HarnessSummary) => void;
}

/** Built without a capture: the harnesses above the agents deployed from code. */
export function HarnessesTable({
  harnesses,
  isFetching,
  onRefresh,
  onDelete,
}: HarnessesTableProps) {
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(harnesses, {
      filtering: {
        filteringFunction: ({ name, id }, filteringText) =>
          [name, id].some((value) =>
            value.toLowerCase().includes(filteringText.trim().toLowerCase()),
          ),
        empty: <EmptyState title="No harnesses" description="You have no harnesses." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No harnesses match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'id' },
    });
  const [selected] = currentSelection(harnesses, collectionProps.selectedItems, ({ id }) => id);

  return (
    <Table
      {...collectionProps}
      items={items}
      selectionType="single"
      selectedItems={selected ? [selected] : []}
      variant="container"
      resizableColumns
      ariaLabels={{
        selectionGroupLabel: 'Harness selection',
        itemSelectionLabel: (_selection, harness) => `Select ${harness.name}`,
        tableLabel: 'Harnesses',
      }}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (harness) => (
            <RouterLink href={harnessPaths.harness(harness.id)}>{harness.name}</RouterLink>
          ),
          sortingField: 'name',
          isRowHeader: true,
        },
        { id: 'id', header: 'ID', cell: (harness) => harness.id, sortingField: 'id' },
        {
          id: 'status',
          header: 'Status',
          cell: (harness) => <RuntimeStatus status={harness.status} />,
        },
        { id: 'version', header: 'Version', cell: (harness) => harness.version ?? EMPTY_VALUE },
        {
          id: 'updatedAt',
          header: 'Last updated',
          cell: (harness) => formatDateTime(harness.updatedAt),
          sortingField: 'updatedAt',
        },
      ]}
      header={
        <Header
          counter={`(${harnesses.length})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh harnesses"
                loading={isFetching}
                onClick={onRefresh}
              />
              <Button
                ariaLabel="Delete harness"
                disabled={!selected || isTransitional(selected.status)}
                onClick={() => selected && onDelete(selected)}
              >
                Delete
              </Button>
              <Button variant="primary" onClick={() => navigate(harnessPaths.createHarness)}>
                Create Harness
              </Button>
            </SpaceBetween>
          }
        >
          Harnesses
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find harnesses"
          filteringAriaLabel="Find harnesses"
          countText={matchCountText(filteredItemsCount)}
        />
      }
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="harnesses"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}
