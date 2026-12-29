import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { RESOURCE_TYPE_LABELS } from '../waf-labels';
import type { ResourceCandidate } from '../waf-types';

const PAGE_SIZE = 10;
const SEARCH_LABEL = 'Search for a resource by its name or type';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ResourceCandidate>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => name,
    sortingComparator: (first, second) => first.name.localeCompare(second.name),
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => RESOURCE_TYPE_LABELS[type],
    sortingComparator: (first, second) => first.type.localeCompare(second.type),
  },
  {
    id: 'webAcl',
    header: 'Protected by',
    cell: ({ webAcl }) => webAcl?.name ?? EMPTY_VALUE,
    sortingComparator: (first, second) =>
      (first.webAcl?.name ?? '').localeCompare(second.webAcl?.name ?? ''),
  },
];

interface ResourceChoiceTableProps {
  title: string;
  info?: ReactNode;
  variant: 'container' | 'embedded';
  items: readonly ResourceCandidate[];
  selected: readonly ResourceCandidate[];
  onSelect: (items: ResourceCandidate[]) => void;
  loading?: boolean;
  actions: ReactNode;
  empty: ReactNode;
}

/** Resources with checkboxes: those to choose from, or those that were chosen. */
export function ResourceChoiceTable({
  title,
  info,
  variant,
  items: allItems,
  selected,
  onSelect,
  loading = false,
  actions,
  empty,
}: ResourceChoiceTableProps) {
  const collection = useCollection(allItems, {
    filtering: {
      filteringFunction: ({ name, type }, filteringText) => {
        const searchText = filteringText.trim().toLowerCase();
        return [name, RESOURCE_TYPE_LABELS[type]].some((text) =>
          text.toLowerCase().includes(searchText),
        );
      },
      empty,
      noMatch: <EmptyState title="No matches" description="No resources match the search." />,
    },
    pagination: { pageSize: PAGE_SIZE },
    sorting: { defaultState: { sortingColumn: COLUMN_DEFINITIONS[0] ?? {} } },
  });
  return (
    <Table
      {...collection.collectionProps}
      variant={variant}
      items={collection.items}
      columnDefinitions={COLUMN_DEFINITIONS}
      trackBy="arn"
      loading={loading}
      loadingText="Loading resources"
      selectionType="multi"
      selectedItems={[...selected]}
      onSelectionChange={({ detail }) => onSelect(detail.selectedItems)}
      ariaLabels={{
        selectionGroupLabel: `${title} selection`,
        allItemsSelectionLabel: () => 'Select all resources',
        itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
        tableLabel: title,
      }}
      header={
        <Header counter={`(${allItems.length})`} info={info} actions={actions}>
          {title}
        </Header>
      }
      filter={
        <TextFilter
          {...collection.filterProps}
          filteringPlaceholder={SEARCH_LABEL}
          filteringAriaLabel={SEARCH_LABEL}
          countText={matchCountText(collection.filteredItemsCount)}
        />
      }
      pagination={
        <Pagination
          {...collection.paginationProps}
          ariaLabels={{
            nextPageLabel: 'Next page',
            previousPageLabel: 'Previous page',
            pageLabel: (pageNumber) => `Page ${pageNumber}`,
          }}
        />
      }
    />
  );
}
