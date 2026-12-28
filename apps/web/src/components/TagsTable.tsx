import { useCollection } from '@cloudscape-design/collection-hooks';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { EMPTY_VALUE } from '../config';
import { matchCountText } from '../utils/match-count';
import { fromTagMap } from '../utils/tags';
import { EmptyState } from './EmptyState';

interface TagsTableProps {
  tags: Readonly<Record<string, string>>;
  /** Shown under "No tags", for example "This queue does not have any tags." */
  emptyDescription?: string;
  title?: string;
  /** Header actions, for example a "Manage tags" button. */
  actions?: ReactNode;
  /** Adds a search box and sorting, for the consoles that have them. */
  filteringPlaceholder?: string;
}

/** Read-only Key / Value table, as on the console's Tags tabs. */
export function TagsTable({
  tags,
  emptyDescription = 'There are no tags associated with this resource.',
  title = 'Tags',
  actions,
  filteringPlaceholder,
}: TagsTableProps) {
  const rows = fromTagMap(tags);
  const canSearch = filteringPlaceholder !== undefined;
  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(rows, {
    filtering: {
      fields: ['key', 'value'],
      empty: <EmptyState title="No tags" description={emptyDescription} />,
      noMatch: <EmptyState title="No matches" description="No tags match the search." />,
    },
    ...(canSearch && {
      sorting: { defaultState: { sortingColumn: { sortingField: 'key' } } },
    }),
  });

  return (
    <Table
      {...collectionProps}
      items={items}
      trackBy="key"
      header={
        <Header counter={`(${rows.length})`} actions={actions}>
          {title}
        </Header>
      }
      filter={
        canSearch && (
          <TextFilter
            {...filterProps}
            filteringPlaceholder={filteringPlaceholder}
            filteringAriaLabel={filteringPlaceholder}
            countText={matchCountText(filteredItemsCount)}
          />
        )
      }
      columnDefinitions={[
        {
          id: 'key',
          header: 'Key',
          cell: (tag) => tag.key,
          isRowHeader: true,
          ...(canSearch && { sortingField: 'key' }),
        },
        {
          id: 'value',
          header: 'Value',
          cell: (tag) => tag.value || EMPTY_VALUE,
          ...(canSearch && { sortingField: 'value' }),
        },
      ]}
    />
  );
}
