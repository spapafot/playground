import { useCollection } from '@cloudscape-design/collection-hooks';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import type { ReactNode } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { MISSING_VALUE } from '../../ec2-format';

/** The console lays the instance key-value blocks out in three columns, row by row. */
const KEY_VALUE_COLUMNS = 3;

/** A value with a copy button, or "-" when there is none. */
export function copyable(label: string, value: string | null | undefined): ReactNode {
  return value ? <CopyableValue label={label} value={value} /> : MISSING_VALUE;
}

interface DetailSectionProps {
  title: string;
  /** "Network Interfaces (1)": the count after the title. */
  counter?: string;
  /** Adds the console's Info link after the title. */
  info?: boolean;
  children: ReactNode;
}

/** An expanded section of an instance tab, as the console's Details tab has them. */
export function DetailSection({ title, counter, info = false, children }: DetailSectionProps) {
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText={title}
      headerCounter={counter}
      headerInfo={info ? <InfoLink topic={title} /> : undefined}
    >
      {children}
    </ExpandableSection>
  );
}

export function DetailPairs({ items }: { items: KeyValuePairsProps.Item[] }) {
  return <KeyValuePairs columns={KEY_VALUE_COLUMNS} items={items} />;
}

interface FilteredTableProps<Item> {
  items: readonly Item[];
  columnDefinitions: ReadonlyArray<TableProps.ColumnDefinition<Item>>;
  filteringPlaceholder: string;
  emptyText: string;
  loading?: boolean;
  loadingText?: string;
  ariaLabel: string;
}

/** A borderless table with the console's text filter, for the tables inside a tab section. */
export function FilteredTable<Item>({
  items,
  columnDefinitions,
  filteringPlaceholder,
  emptyText,
  loading = false,
  loadingText,
  ariaLabel,
}: FilteredTableProps<Item>) {
  const {
    items: filtered,
    collectionProps,
    filterProps,
  } = useCollection(items, {
    filtering: {
      empty: <EmptyState title={emptyText} description="" />,
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    sorting: {},
  });
  return (
    <Table
      {...collectionProps}
      variant="borderless"
      items={filtered}
      columnDefinitions={columnDefinitions}
      loading={loading}
      loadingText={loadingText}
      ariaLabels={{ tableLabel: ariaLabel }}
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder={filteringPlaceholder}
          filteringAriaLabel={filteringPlaceholder}
        />
      }
    />
  );
}
