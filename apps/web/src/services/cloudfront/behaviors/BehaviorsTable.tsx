import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { behaviorLabel } from '../cloudfront-format';
import type { Behavior } from '../cloudfront-types';

export interface BehaviorRow extends Behavior {
  /** From 0, as in the console. */
  precedence: number;
}

const keyOf = ({ pathPattern }: Behavior) => pathPattern ?? '';

interface BehaviorsTableProps {
  rows: BehaviorRow[];
  columnDefinitions: TableProps.ColumnDefinition<BehaviorRow>[];
  getSearchTexts: (row: BehaviorRow) => string[];
  isRefreshing: boolean;
  onRefresh: () => void;
  renderActions: (selected: BehaviorRow | undefined) => ReactNode;
}

/**
 * All behaviors on one page, as in the console, in place of ResourceTable: a row that moves must
 * not leave the page that shows it, because its selection would go too.
 */
export function BehaviorsTable({
  rows,
  columnDefinitions,
  getSearchTexts,
  isRefreshing,
  onRefresh,
  renderActions,
}: BehaviorsTableProps) {
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(rows, {
    filtering: {
      filteringFunction: (row, filteringText) => {
        const searchText = filteringText.trim().toLowerCase();
        return getSearchTexts(row).some((text) => text.toLowerCase().includes(searchText));
      },
      noMatch: (
        <EmptyState
          title="No matches"
          description="No behaviors match the search."
          action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    selection: { trackBy: keyOf },
  });
  // The collection keeps the row as it was when the user selected it
  const [selection] = collectionProps.selectedItems ?? [];
  const selected = selection && rows.find((row) => keyOf(row) === keyOf(selection));

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={columnDefinitions}
      variant="container"
      resizableColumns
      wrapLines
      selectionType="single"
      trackBy={keyOf}
      enableKeyboardNavigation
      ariaLabels={{
        selectionGroupLabel: 'Behaviors selection',
        itemSelectionLabel: (_selection, { pathPattern }) => `Select ${behaviorLabel(pathPattern)}`,
        tableLabel: 'Behaviors',
      }}
      header={
        <Header
          variant="h2"
          counter={formatSelectionCounter(rows.length, selected !== undefined)}
          info={<InfoLink topic="Behaviors" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh behaviors"
                loading={isRefreshing}
                onClick={onRefresh}
              />
              {renderActions(selected)}
            </SpaceBetween>
          }
        >
          Behaviors
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Find behaviors"
          filteringAriaLabel="Find behaviors"
          countText={matchCountText(filteredItemsCount)}
        />
      }
    />
  );
}
